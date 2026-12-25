// Browser-local IndexedDB storage for real uploaded prescription images/PDFs.
// Avoids storing large binary payloads inside Firestore documents or localStorage.

const DB_NAME = 'smart_pharmacy_rx_files';
const STORE_NAME = 'attachments';
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB client-side guard

export interface StoredRxAttachment {
  key: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  size: number;
  uploadedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function saveRxAttachment(key: string, file: File): Promise<boolean> {
  if (file.size > MAX_BYTES) {
    throw new Error('File exceeds 5 MB limit.');
  }
  const allowed =
    file.type.startsWith('image/') || file.type === 'application/pdf';
  if (!allowed) {
    throw new Error('Only PDF, PNG, or JPG prescription files are supported.');
  }
  const dataUrl = await readAsDataUrl(file);
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      key,
      fileName: file.name,
      mimeType: file.type,
      dataUrl,
      size: file.size,
      uploadedAt: Date.now(),
    } satisfies StoredRxAttachment);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRxAttachment(key: string): Promise<StoredRxAttachment | null> {
  if (!key) return null;
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as StoredRxAttachment) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}
