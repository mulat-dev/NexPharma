import { useMemo } from 'react';

// Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1–10)
// Produces crisp, offline-capable, scannable SVG QR codes for thermal receipts.

interface VersionSpec {
  version: number;
  size: number;
  ecPerBlock: number;
  blocks: number[]; // data codeword count per block
  align: number[];
  remainder: number;
}

const VERSION_SPECS_M: VersionSpec[] = [
  { version: 1, size: 21, ecPerBlock: 10, blocks: [16], align: [], remainder: 0 },
  { version: 2, size: 25, ecPerBlock: 16, blocks: [28], align: [6, 18], remainder: 7 },
  { version: 3, size: 29, ecPerBlock: 26, blocks: [44], align: [6, 22], remainder: 7 },
  { version: 4, size: 33, ecPerBlock: 18, blocks: [32, 32], align: [6, 26], remainder: 7 },
  { version: 5, size: 37, ecPerBlock: 24, blocks: [43, 43], align: [6, 30], remainder: 7 },
  { version: 6, size: 41, ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34], remainder: 7 },
  { version: 7, size: 45, ecPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38], remainder: 0 },
  { version: 8, size: 49, ecPerBlock: 22, blocks: [38, 38, 39, 39], align: [6, 24, 42], remainder: 0 },
  { version: 9, size: 53, ecPerBlock: 22, blocks: [36, 36, 36, 37, 37], align: [6, 26, 46], remainder: 0 },
  { version: 10, size: 57, ecPerBlock: 26, blocks: [43, 43, 43, 43, 44], align: [6, 28, 50], remainder: 0 },
];

// Precompute GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

function bchFormatBits(mask: number): number {
  // ECC Level M indicator = 0b00
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function bchVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function pickVersion(byteLen: number): VersionSpec {
  for (const spec of VERSION_SPECS_M) {
    const totalData = spec.blocks.reduce((a, b) => a + b, 0);
    const headerBits = 4 + (spec.version <= 9 ? 8 : 16);
    const capacity = Math.floor((totalData * 8 - headerBits) / 8);
    if (byteLen <= capacity) return spec;
  }
  return VERSION_SPECS_M[VERSION_SPECS_M.length - 1];
}

function encodeBytesToCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const totalData = spec.blocks.reduce((a, b) => a + b, 0);
  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((totalData * 8 - 4 - countBits) / 8);
  const sliced = bytes.length > maxBytes ? bytes.slice(0, maxBytes) : bytes;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(sliced.length, countBits);
  for (const b of sliced) pushBits(b, 8);

  const maxBits = totalData * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminator; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    codewords.push(val);
  }

  const pads = [0xec, 0x11];
  let pi = 0;
  while (codewords.length < totalData) {
    codewords.push(pads[pi % 2]);
    pi++;
  }

  // Split into blocks & compute EC per block
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (const size of spec.blocks) {
    const blk = codewords.slice(offset, offset + size);
    offset += size;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const out: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]);
    }
  }
  return out;
}

function createMatrix(size: number): { grid: boolean[][]; fixed: boolean[][] } {
  const grid = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  return { grid, fixed };
}

function setModule(
  grid: boolean[][],
  fixed: boolean[][],
  r: number,
  c: number,
  val: boolean,
  isFixed = true
) {
  if (r < 0 || c < 0 || r >= grid.length || c >= grid.length) return;
  grid[r][c] = val;
  if (isFixed) fixed[r][c] = true;
}

function placeFinder(grid: boolean[][], fixed: boolean[][], row: number, col: number) {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= grid.length || c >= grid.length) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setModule(grid, fixed, r, c, inOuter && (isBorder || isCenter));
    }
  }
}

function placeAlignment(grid: boolean[][], fixed: boolean[][], centerR: number, centerC: number) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(grid, fixed, centerR + dr, centerC + dc, isDark);
    }
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function placeFormatBits(grid: boolean[][], fixed: boolean[][], mask: number) {
  const size = grid.length;
  const bits = bchFormatBits(mask);
  const getBit = (i: number) => ((bits >> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) setModule(grid, fixed, 8, i, getBit(14 - i));
  setModule(grid, fixed, 8, 7, getBit(8));
  setModule(grid, fixed, 8, 8, getBit(7));
  setModule(grid, fixed, 7, 8, getBit(6));
  for (let i = 9; i <= 14; i++) setModule(grid, fixed, 14 - i, 8, getBit(14 - i));

  for (let i = 0; i <= 6; i++) setModule(grid, fixed, size - 1 - i, 8, getBit(14 - i));
  setModule(grid, fixed, size - 8, 8, true); // Dark module
  for (let i = 7; i <= 14; i++) setModule(grid, fixed, 8, size - 15 + i, getBit(14 - i));
}

function placeVersionBits(grid: boolean[][], fixed: boolean[][], version: number) {
  if (version < 7) return;
  const size = grid.length;
  const bits = bchVersionBits(version);
  for (let i = 0; i < 18; i++) {
    const bit = ((bits >> i) & 1) === 1;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setModule(grid, fixed, b, a, bit);
    setModule(grid, fixed, a, b, bit);
  }
}

function computePenalty(grid: boolean[][]): number {
  const size = grid.length;
  let score = 0;
  // Rule 1: runs of 5+ identical modules
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) {
        score += 3;
      }
    }
  }
  return score;
}

function buildQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = pickVersion(bytes.length);
  const codewords = encodeBytesToCodewords(bytes, spec);
  const bits: boolean[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) bits.push(((cw >> i) & 1) === 1);
  }
  for (let i = 0; i < spec.remainder; i++) bits.push(false);

  const size = spec.size;
  const { grid: baseGrid, fixed } = createMatrix(size);

  // Finder patterns
  placeFinder(baseGrid, fixed, 0, 0);
  placeFinder(baseGrid, fixed, 0, size - 7);
  placeFinder(baseGrid, fixed, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setModule(baseGrid, fixed, 6, i, dark);
    setModule(baseGrid, fixed, i, 6, dark);
  }

  // Alignment patterns (skip only the 3 corners overlapping finder patterns)
  const lastAlign = spec.align[spec.align.length - 1];
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (
        (ar === 6 && ac === 6) ||
        (ar === 6 && ac === lastAlign) ||
        (ar === lastAlign && ac === 6)
      ) {
        continue;
      }
      placeAlignment(baseGrid, fixed, ar, ac);
    }
  }

  // Reserve format & version strips before data placement
  placeFormatBits(baseGrid, fixed, 0);
  placeVersionBits(baseGrid, fixed, spec.version);

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!fixed[r][c]) {
          baseGrid[r][c] = bitIdx < bits.length ? bits[bitIdx++] : false;
        }
      }
    }
    upward = !upward;
  }

  // Pick best mask pattern
  let bestGrid = baseGrid;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseGrid.map((row) => [...row]);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!fixed[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    placeFormatBits(candidate, fixed, mask);
    const score = computePenalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return bestGrid;
}

export function ReceiptQrCode({
  value,
  size = 112,
  label = 'Receipt verification QR code',
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const { pathD, moduleCount } = useMemo(() => {
    const matrix = buildQrMatrix(value);
    const n = matrix.length;
    const parts: string[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          parts.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return { pathD: parts.join(''), moduleCount: n };
  }, [value]);

  const quiet = 4;
  const vb = moduleCount + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${vb} ${vb}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
      className="bg-white rounded border border-light-outline-variant shrink-0"
    >
      <rect x={-quiet} y={-quiet} width={vb} height={vb} fill="#FFFFFF" />
      <path d={pathD} fill="#111827" />
    </svg>
  );
}
