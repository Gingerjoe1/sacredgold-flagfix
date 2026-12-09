// Remap/patch builder.
//   node src/build-patch.ts <original SacredGoldComplete.nds> [out.bps] [--write-rom <new-fixed.nds>]
//
// Reads the original ROM, checks it is the expected Sacred Gold v1.05 Complete build, checks that every
// edit site in data/edits.json still holds its expected old u16 value, checks the edit list agrees with the
// remap table in data/remap.json, then builds the BPS patch (and optionally the fixed ROM). Never overwrites.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBps, crc32, sha256, hex32, type Edit } from "./bps.ts";
import { ROM_SIZE, ORIGINAL, FIXED, PATCH_SHA256 } from "./rom-info.ts";

const args = process.argv.slice(2);
const wi = args.indexOf("--write-rom");
const romOut = wi >= 0 ? args[wi + 1] : undefined;
if (wi >= 0) args.splice(wi, 2);
const [romPath, bpsOut = "out/SacredGoldComplete-fixed.rebuilt.bps"] = args;
if (!romPath) { console.error("usage: node src/build-patch.ts <original SacredGoldComplete.nds> [out.bps] [--write-rom <new-fixed.nds>]"); process.exit(2); }
for (const p of [bpsOut, romOut]) if (p && existsSync(p)) throw new Error("refusing to overwrite " + p);

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const { edits } = JSON.parse(readFileSync(here("../data/edits.json"), "utf8")) as { edits: Edit[] };
const maps = JSON.parse(readFileSync(here("../data/remap.json"), "utf8")) as { flags: [number, number][]; vars: [number, number][] };

const rom = readFileSync(romPath);
if (rom.length !== ROM_SIZE) throw new Error(`ROM size ${rom.length} != ${ROM_SIZE}`);
const romSha = sha256(rom);
if (romSha !== ORIGINAL.sha256) throw new Error(`ROM sha256 ${romSha} is not the expected original ${ORIGINAL.sha256}`);
if (crc32(rom) !== ORIGINAL.crc32) throw new Error("ROM CRC32 mismatch");

// edit list vs remap table
const flagMap = new Map(maps.flags), varMap = new Map(maps.vars);
let bad = 0, objid = 0;
for (const e of edits) {
  if (e.kind.startsWith("objid")) { objid++; continue; }
  const m = e.kind.includes("var") ? varMap : flagMap;
  if (m.get(e.old) !== e.new) { bad++; console.error(`edit ${e.kind} @${e.rom}: ${e.old.toString(16)} -> ${e.new.toString(16)} not in remap table`); }
}
if (bad) throw new Error(`${bad} edits disagree with the remap table`);

// edit sites in the ROM hold the expected old values
let mismatch = 0;
for (const e of edits) { const cur = rom.readUInt16LE(e.rom); if (cur !== e.old) { mismatch++; console.error(`ROM @${e.rom}: ${cur.toString(16)} != expected old ${e.old.toString(16)}`); } }
if (mismatch) throw new Error(`${mismatch} edit sites do not hold the expected old value`);

// build the fixed ROM in memory and check its identity
const fixed = Buffer.from(rom);
for (const e of edits) fixed.writeUInt16LE(e.new, e.rom);
const fixedSha = sha256(fixed), fixedCrc = crc32(fixed);
if (fixedSha !== FIXED.sha256 || fixedCrc !== FIXED.crc32) throw new Error(`fixed ROM mismatch: sha256 ${fixedSha} crc32 ${hex32(fixedCrc)}`);

const bps = buildBps(edits, ROM_SIZE, ORIGINAL.crc32, FIXED.crc32);
const bpsSha = sha256(bps);
console.log(`edits ${edits.length} (remap: ${maps.flags.length} flags, ${maps.vars.length} vars; object-id fixes: ${objid})`);
console.log(`original ROM ok: sha256 ${romSha}`);
console.log(`fixed ROM ok:    sha256 ${fixedSha}`);
console.log(`patch: ${bps.length} bytes, sha256 ${bpsSha}${bpsSha === PATCH_SHA256 ? " (identical to patch/SacredGoldComplete-fixed.bps)" : " (DIFFERS from published patch!)"}`);
if (bpsSha !== PATCH_SHA256) process.exitCode = 1;
mkdirSync(dirname(bpsOut), { recursive: true });
writeFileSync(bpsOut, bps, { flag: "wx" });
console.log("wrote", bpsOut);
if (romOut) { mkdirSync(dirname(romOut), { recursive: true }); writeFileSync(romOut, fixed, { flag: "wx" }); console.log("wrote", romOut); }
