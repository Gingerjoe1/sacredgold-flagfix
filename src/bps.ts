// Minimal BPS (Beat Patch System) reader/writer. No dependencies.
import { createHash } from "node:crypto";

const T = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c; }
export const crc32 = (b: Uint8Array): number => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export const sha256 = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");
export const hex32 = (n: number): string => "0x" + n.toString(16).toUpperCase().padStart(8, "0");

export type Edit = { rom: number; old: number; new: number; kind: string; narc?: string; file?: number; pos?: number };

// Builds a BPS that copies the source everywhere except the listed 2-byte (u16, little-endian) edits,
// which are written as TargetRead actions. Edits must be sorted by offset and not overlap.
export function buildBps(edits: Edit[], srcSize: number, srcCrc: number, tgtCrc: number): Buffer {
  const out: number[] = [];
  const vint = (n: number) => { for (;;) { const x = n % 128; n = Math.floor(n / 128); if (n === 0) { out.push(0x80 | x); break; } out.push(x); n--; } };
  for (const c of "BPS1") out.push(c.charCodeAt(0));
  vint(srcSize); vint(srcSize); vint(0);
  let pos = 0;
  for (const e of edits) {
    if (e.rom < pos) throw new Error(`edits overlap or are unsorted at ${e.rom}`);
    if (e.rom > pos) vint((e.rom - pos - 1) * 4 + 0); // SourceRead
    vint((2 - 1) * 4 + 1); out.push(e.new & 0xff, e.new >> 8); pos = e.rom + 2; // TargetRead 2 bytes
  }
  if (pos < srcSize) vint((srcSize - pos - 1) * 4 + 0);
  const u32 = (v: number) => out.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
  u32(srcCrc); u32(tgtCrc);
  u32(crc32(Uint8Array.from(out)));
  return Buffer.from(out);
}

export type BpsInfo = { sourceSize: number; targetSize: number; sourceCrc: number; targetCrc: number; patchCrc: number; targetReads: { offset: number; data: Buffer }[] };

// Applies a BPS patch to source. Checks the patch CRC, source size/CRC and target CRC.
export function applyBps(src: Buffer, p: Buffer): { out: Buffer; info: BpsInfo } {
  if (p.subarray(0, 4).toString("latin1") !== "BPS1") throw new Error("not a BPS patch");
  const patchCrc = p.readUInt32LE(p.length - 4);
  if (crc32(p.subarray(0, p.length - 4)) !== patchCrc) throw new Error("patch CRC mismatch (patch file is corrupt)");
  let i = 4;
  const vint = () => { let data = 0, shift = 1; for (;;) { const x = p[i++]; data += (x & 0x7f) * shift; if (x & 0x80) break; shift *= 128; data += shift; } return data; };
  const sourceSize = vint(), targetSize = vint(), metaSize = vint(); i += metaSize;
  if (src.length !== sourceSize) throw new Error(`source size ${src.length} != ${sourceSize} (wrong ROM?)`);
  const sourceCrc = p.readUInt32LE(p.length - 12), targetCrc = p.readUInt32LE(p.length - 8);
  if (crc32(src) !== sourceCrc) throw new Error(`source CRC mismatch: ROM is ${hex32(crc32(src))}, patch expects ${hex32(sourceCrc)} (wrong or already-patched ROM?)`);
  const out = Buffer.alloc(targetSize); let o = 0, sRel = 0, tRel = 0; const end = p.length - 12;
  const targetReads: { offset: number; data: Buffer }[] = [];
  while (i < end) {
    const d = vint(), cmd = d & 3, len = Math.floor(d / 4) + 1;
    if (cmd === 0) { src.copy(out, o, o, o + len); o += len; }
    else if (cmd === 1) { targetReads.push({ offset: o, data: Buffer.from(p.subarray(i, i + len)) }); p.copy(out, o, i, i + len); i += len; o += len; }
    else {
      const v = vint(); const off = (v & 1 ? -1 : 1) * Math.floor(v / 2);
      if (cmd === 2) { sRel += off; src.copy(out, o, sRel, sRel + len); sRel += len; o += len; }
      else { tRel += off; for (let k = 0; k < len; k++) out[o++] = out[tRel++]; }
    }
  }
  if (crc32(out) !== targetCrc) throw new Error("target CRC mismatch");
  return { out, info: { sourceSize, targetSize, sourceCrc, targetCrc, patchCrc, targetReads } };
}
