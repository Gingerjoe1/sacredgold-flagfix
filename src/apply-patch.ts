// Apply the BPS patch: node src/apply-patch.ts <original.nds> <patch.bps> [<new-output.nds>]
// Checks the patch CRC, the source CRC and the target CRC, and compares the output SHA-256 with the expected fixed ROM.
// Without an output path it only reports hashes and writes nothing. Never overwrites an existing file.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { applyBps, crc32, sha256, hex32 } from "./bps.ts";
import { FIXED } from "./rom-info.ts";

const [srcPath, patchPath, outPath] = process.argv.slice(2);
if (!srcPath || !patchPath) { console.error("usage: node src/apply-patch.ts <original.nds> <patch.bps> [<new-output.nds>]"); process.exit(2); }
if (outPath && existsSync(outPath)) throw new Error("refusing to overwrite " + outPath);
const { out } = applyBps(readFileSync(srcPath), readFileSync(patchPath));
const s = sha256(out);
console.log("all BPS checksums ok; output size", out.length, "crc32", hex32(crc32(out)));
console.log("output sha256", s, s === FIXED.sha256 ? "(matches expected fixed ROM)" : "(does NOT match expected fixed ROM)");
if (s !== FIXED.sha256) process.exitCode = 1;
if (outPath) { writeFileSync(outPath, out, { flag: "wx" }); console.log("wrote", outPath); }
