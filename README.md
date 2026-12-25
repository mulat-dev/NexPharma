# NexPharma

**NexPharma** is a full-stack pharmacy operations suite built for multi-branch dispensing, FEFO batch inventory management, point-of-sale checkout, online storefront ordering, prescription review, and last-mile courier delivery.

---

## Features

- **Role-Based Portals**
  - **Admin Suite:** Operations dashboard, product catalog, FEFO batch inventory & expiry tracking, purchase orders, prescription review queue, patient directory, stock returns, controlled substances ledger, financial analytics (Live DB & projected views), and system settings.
  - **POS Terminal:** Fast checkout with USB/Bluetooth barcode scanner support, Telebirr / CBE Birr / Card payment references, held sales, real-time shift elapsed timer, and 80mm thermal receipt printing.
  - **Online Storefront:** Customer catalog with prescription file uploads & in-app preview.
  - **Courier Delivery Portal:** Assigned stops queue, live user-initiated GPS tracking (`Locate Me` / `Stop Live GPS`), interactive Google Maps route display with driving distance & ETA, real one-tap `tel:` calling, external Google Maps turn-by-turn navigation handoff, copy phone/address actions, and proof-of-delivery recording with ID & COD verification.
- **QR Receipt Verification:** Pure TypeScript ISO/IEC 18004 QR code generator printed on receipts linking to `#/verify/<orderId>` for offline-capable authenticity checks against Firestore.
- **Real-Time Operations:** Live ticking header clock, persistent per-shift elapsed timer, and dynamic date calculations for batch expiry countdowns, orders, and receipts.
- **Bilingual UI (`EN | አማ`):** Instant English and Amharic language toggle persisted in `localStorage`.
- **Custom Branding & Visuals:** NexPharma brand mark/lockup, custom 3D frosted-glass icons across navigation and KPIs, and responsive header/layout optimized for phone, tablet, and desktop viewports.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4
- **Icons & Assets:** `@phosphor-icons/react`, custom 3D PNG icon set
- **Backend & Auth:** Firebase Firestore & Firebase Authentication (Google Sign-In) with security rules (`firestore.rules`)
- **Maps & Routing:** Google Maps Platform via `@vis.gl/react-google-maps` (Maps JavaScript API, Places API (New), Routes API)
- **Client Storage:** Browser `IndexedDB` for prescription attachment previews; `localStorage` for language preference and active shift start time

---

## Getting Started

### Prerequisites

- **Node.js** 18+
- A **Firebase** project with Firestore and Google Authentication enabled
- A **Google Maps Platform** API key (with Maps JavaScript API, Places API (New), and Routes API enabled) for the interactive delivery map preview

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env` file in the project root (do not commit secrets):

```env
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key
```

> Restrict your Google Maps API key to your HTTP referrers and required APIs in Google Cloud Console.

### Running Locally

```bash
npm run dev
```

The app runs on `http://localhost:3000`.

### Build & Type Check

```bash
npm run lint    # TypeScript check (tsc --noEmit)
npm run build   # Production build to dist/
```

---

## Project Structure

```text
├── public/assets/
│   ├── icons/                # Custom 3D PNG icons
│   ├── nexpharma-logo.png    # Full brand lockup
│   └── nexpharma-mark.png    # Icon mark & favicon
├── src/
│   ├── components/           # AppShell, PosPortalShell, LiveClock, BrandLogo, Icon3D,
│   │                         # DeliveryRouteMap, ReceiptQrCode, AuthGate, UiPrimitives
│   ├── context/              # PharmacyContext (Firestore sync & app state)
│   ├── data/                 # Initial seed data
│   ├── services/             # Firestore serializers & audit logging
│   ├── utils/                # Formatting, live dates, i18n (EN/አማ), QR verify, Rx store
│   ├── views/                # Dashboard, POS, Inventory, Products, Purchases, Store,
│   │                         # Prescriptions, Patients, Returns, Ledger, Delivery,
│   │                         # Analytics, Settings, VerifyReceipt
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── firestore.rules           # Firestore security rules
├── firebase-blueprint.json   # Database schema blueprint
└── vite.config.ts
```

---

## Notes

- Configure your pharmacy name, license ID, branch addresses, and currency (`ETB`) in **Settings** after initial sign-in.
- Uploaded prescription image attachments are currently stored locally in browser `IndexedDB` on the uploading device. For multi-device attachment access across branches, connect Firebase Storage.
- External `tel:` calling and Google Maps turn-by-turn navigation links remain active even if the embedded map key is unavailable.

---

## License

MIT
