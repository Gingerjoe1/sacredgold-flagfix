// Save migration for the flag/var remap: node src/migrate-save.ts <in.sav> <new-out.sav> [remap.json]
// For a save made on the unpatched ROM: copies each remapped flag bit / variable value from its old
// out-of-range location to its new in-range slot in the ACTIVE general block, then fixes that block's CRC16.
// The old overflow bytes are left as they were. Never overwrites an existing file.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [inp, outp, mapsPath = fileURLToPath(new URL("../data/remap.json", import.meta.url))] = process.argv.slice(2);
if (!inp || !outp) { console.error("usage: node src/migrate-save.ts <in.sav> <new-out.sav> [remap.json]"); process.exit(2); }

// HeartGold/SoulSilver save layout: two 0x40000 partitions; general block at the start of each, size 0xF628.
const PART = 0x40000, GEN = 0xf628, WORK = 0xde4, FLAG = 0x10c4;
const crc16 = (b: Uint8Array) => { let c = 0xffff; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; };
const cmp = (a: number, b: number) => (a === 0xffffffff && b !== 0xfffffffe) ? 1 : (b === 0xffffffff && a !== 0xfffffffe) ? 0 : a > b ? 0 : a < b ? 1 : 2;

const sav = readFileSync(inp);
if (sav.length !== 0x80000) throw new Error(`unexpected save size ${sav.length} (expected 524288)`);
const o1 = GEN - 0x14; let r = cmp(sav.readUInt32LE(o1), sav.readUInt32LE(o1 + PART)); if (r === 2) r = cmp(sav.readUInt32LE(o1 + 4), sav.readUInt32LE(o1 + 4 + PART)) === 1 ? 1 : 0;
const g = r === 0 ? 0 : PART;
if (crc16(sav.subarray(g, g + GEN - 0x10)) !== sav.readUInt16LE(g + GEN - 2)) throw new Error("input active block checksum invalid");

const maps = JSON.parse(readFileSync(mapsPath, "utf8")) as { flags: [number, number][]; vars: [number, number][] };
const getF = (f: number) => (sav[g + FLAG + (f >> 3)] >> (f & 7)) & 1;
const setF = (f: number, v: number) => { const a = g + FLAG + (f >> 3); sav[a] = v ? sav[a] | (1 << (f & 7)) : sav[a] & ~(1 << (f & 7)) & 0xff; };
const hx = (n: number) => "0x" + n.toString(16).toUpperCase();
const setFlags: string[] = [], warn: string[] = [];
for (const [oldF, newF] of maps.flags) { const v = getF(oldF); if (getF(newF)) warn.push(`new flag ${hx(newF)} was already set`); setF(newF, v); if (v) setFlags.push(`${hx(oldF)}->${hx(newF)}`); }
const varVals: string[] = [];
for (const [oldV, newV] of maps.vars) {
  const v = sav.readUInt16LE(g + WORK + 2 * (oldV - 0x4000));
  const cur = sav.readUInt16LE(g + WORK + 2 * (newV - 0x4000));
  if (cur) warn.push(`new var ${hx(newV)} was ${cur}`);
  sav.writeUInt16LE(v, g + WORK + 2 * (newV - 0x4000));
  if (v) varVals.push(`${hx(oldV)}=${v}->${hx(newV)}`);
}
sav.writeUInt16LE(crc16(sav.subarray(g, g + GEN - 0x10)), g + GEN - 2);
writeFileSync(outp, sav, { flag: "wx" });
console.log(`active general block @${hx(g)}; flags copied ${maps.flags.length} (set: ${setFlags.length}); vars copied ${maps.vars.length} (nonzero: ${varVals.length})`);
console.log("set flags:", setFlags.join(" ") || "none");
console.log("nonzero vars:", varVals.join(" ") || "none");
console.log("warnings:", warn.join("; ") || "none");
console.log("wrote", outp);
