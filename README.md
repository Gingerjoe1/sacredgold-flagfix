# Sacred Gold v1.05 Complete: out-of-range flag/variable fix

A patch for Drayano's **Pokémon Sacred Gold v1.05 "Complete"** (HeartGold base) that fixes the black screens and
save-data corruption around the Safari Zone / Route 47 Rocket arc.

**No ROM and no save file are included.** You need your own copy of the unpatched `SacredGoldComplete.nds`.

## The bug

Some of the scripts Drayano added for the Rocket / Safari arc use event flags and variables numbered past the end
of the space the save sets aside for them:

- **Flags** `0x3F54`–`0x3FFF`. The game only stores flags `0x0000`–`0x0B5F` (2,912 flags), and the flag code has no
  bounds check. Reading or writing one of these lands in unrelated save memory, in the Pal Pad area of the save.
- **Variables** `0x612E`–`0x61A9`. The game's variables are `0x4000`–`0x416F`. These land in the Chatot recorded-cry
  area of the save.

So every time the arc advanced, it overwrote other save data, and the arc itself could break (the black screen).

The diagnosis was an ID clash, the same kind of thing as a Skyrim or Fallout mod that breaks a DLC because two
pieces of content claim the same ID: the hack's added quest needed its own IDs that didn't step on the original game's
storage. (The Lagging Tail item ball itself was fine; the clash was in the quest flags and variables.)

Separately, two characters at the Safari Zone Gate and one in its Pokémon Center shared object IDs with other
characters in the same event file.

## What the patch changes

| | Count |
|---|---|
| Out-of-range flags moved to unused slots `0x840`–`0x8DD` | 158 |
| Out-of-range variables moved to unused slots `0x4152`–`0x4166` | 21 |
| Duplicate object IDs fixed | 3 |
| Total 2-byte (u16) edits | 579 |
| Bytes that differ between original and fixed ROM | 1,155 |

Where the edits are:

- Script archive `a/0/1/2`: SetFlag 187, ClearFlag 54, CheckFlag 115, SetVar 27.
- Event archive `a/0/3/2`: object visibility flags 172, trigger variables 21, object IDs 3.

Object ID fixes:

- Safari Zone Gate (event 168), object entry 8: ID 6 → 8 (restores the vanilla ID)
- Safari Zone Gate (event 168), object entry 16: ID 15 → 16
- Safari Zone Gate Pokémon Center 1F (event 486), object entry 10: ID 0 → 10

All edits are the same size, so the ROM's file table and file allocation table are unchanged.

**How the new slots were chosen:** every new flag and variable slot was checked to be unused in both Sacred Gold
and vanilla HeartGold: a full disassembly of all 965 script files, an exact byte scan of every script file, the
object flags and trigger variables in all 491 event files, and the flag/variable names and ranges defined in the
pret HeartGold decompilation. Reserved ranges (map-temporary flags, hidden items, trainers, system/daily flags)
were avoided. The new flags sit in the free run `0x832`–`0x95F`.

Full mapping: [`data/remap-table.txt`](data/remap-table.txt) (readable) and [`data/remap.json`](data/remap.json).
Every individual edit, with its ROM offset, old value and new value: [`data/edits.json`](data/edits.json).

## The patch

Two patches with the same effect: BPS and xdelta (VCDIFF). Use either one.

| File | Size | SHA-256 | CRC32 |
|---|---|---|---|
| Input: original `SacredGoldComplete.nds` | 131,037,664 | `49f29848878406990ea288f26872d4355c92c4a2677f56973750bbf2566c13c1` | `8376BF92` |
| Output: `SacredGoldComplete-fixed.nds` | 131,037,664 | `8baf730fe0660227800d1e66a132b855e0b2d07f965e1a6e4b14f3e0e72c1869` | `9EF3E16C` |
| Patch (BPS): `patch/SacredGoldComplete-fixed.bps` | 2,675 | `c6d322e1699580f7a2c690e2a86c100e9bafcfd8093f7b792db20ecbcbf388b9` | |
| Patch (xdelta): `patch/SacredGoldComplete-fixed.xdelta` | 3,376 | `7fa930388dc7b36ccd3408bf71708890c399bef59d86b95b12ec6a864302db38` | |

## How to apply

**Floating IPS (Flips), graphical:** open Flips → *Apply Patch* → choose `SacredGoldComplete-fixed.bps` → choose your
original `SacredGoldComplete.nds` → save the result as a new file, e.g. `SacredGoldComplete-fixed.nds`.

**Floating IPS, command line:**

```
flips --apply patch/SacredGoldComplete-fixed.bps SacredGoldComplete.nds SacredGoldComplete-fixed.nds
```

**With the included TypeScript tool (Node.js 22.18+):**

```
node src/apply-patch.ts SacredGoldComplete.nds patch/SacredGoldComplete-fixed.bps SacredGoldComplete-fixed.nds
```

The BPS patch stores checksums for the patch, the input ROM and the output ROM, so a patcher refuses a wrong or
already-patched ROM. After patching, check the output:

```
sha256sum SacredGoldComplete-fixed.nds
```

It should be `8baf730fe0660227800d1e66a132b855e0b2d07f965e1a6e4b14f3e0e72c1869`.

**xdelta3, command line:**

```
xdelta3 -d -s SacredGoldComplete.nds patch/SacredGoldComplete-fixed.xdelta SacredGoldComplete-fixed.nds
```

**Delta Patcher (Windows/macOS/Linux, graphical):** open Delta Patcher → *Original file*: your
`SacredGoldComplete.nds` → *XDelta patch*: `SacredGoldComplete-fixed.xdelta` → *Apply patch*. If it offers to back up
the original, leave that on. Afterwards, check the output's SHA-256 as above.

**Rom Patcher JS (browser, https://www.marcrobledo.com/RomPatcher.js/):** *ROM file*: your `SacredGoldComplete.nds` →
*Patch file*: `SacredGoldComplete-fixed.xdelta` (or the `.bps`) → *Apply patch*, then download the patched ROM.
Everything runs in your browser.

Both patches were checked: each one applied to the original ROM reproduces the fixed ROM byte-for-byte
(SHA-256 `8baf730f…1869`).

Keep your original ROM. Don't overwrite it.

## Existing saves: run the save migrator

A save made on the **unpatched** ROM has its Rocket-arc progress stored in the old out-of-range locations. The patched
game reads the new slots, so without migration that progress would look lost. The migrator copies each remapped flag
and variable value from its old location to its new slot in the active save block and fixes that block's checksum.
It writes a new file and never changes the input.

Back up your save first, and close the emulator before copying it.

```
node src/migrate-save.ts SacredGoldComplete.sav SacredGoldComplete-fixed.sav
```

Then give the output save the same name as the patched ROM (emulators such as melonDS pair `X.nds` with `X.sav`).

A brand-new game started on the patched ROM does not need migration.

## Tools

TypeScript, run directly by Node.js 22.18 or newer (no install step, no dependencies).

| Tool | What it does |
|---|---|
| `src/build-patch.ts` | Rebuilds the BPS from `data/edits.json` and `data/remap.json`. Checks the input ROM is the expected original, that every edit site holds its expected old value, and that the edit list agrees with the remap table. Confirms the rebuilt patch is byte-identical to `patch/SacredGoldComplete-fixed.bps`. |
| `src/apply-patch.ts` | Applies the BPS and checks all checksums and the output SHA-256. |
| `src/migrate-save.ts` | Migrates a save made on the unpatched ROM (see above). |
| `src/bps.ts` | BPS reader/writer and CRC32 used by the tools. |

```
npm run build-patch -- SacredGoldComplete.nds out/rebuilt.bps
npm run apply-patch -- SacredGoldComplete.nds patch/SacredGoldComplete-fixed.bps out/SacredGoldComplete-fixed.nds
npm run migrate-save -- SacredGoldComplete.sav out/SacredGoldComplete-fixed.sav
```

(`npm run` is optional and runs from the repository root, so relative paths are relative to the root; `node src/<tool>.ts ...` does the same.)

## Testing

Played through the fixed game normally, start to finish, and beat the Elite Four, with zero bugs (December 8, 2026).

The patch was also checked mechanically: applying it to the original ROM reproduces the fixed ROM byte-for-byte
(SHA-256 above), and rebuilding it with `src/build-patch.ts` gives a byte-identical BPS. The migrator reproduces the
migrated saves used during testing byte-for-byte.

## Related work (found after this fix was built; not used as sources)

- **Sacred Gold Plus 1.3.1**, a separate fork by Umberto-DEV
  ([bug-fix notes](https://github.com/Umberto-DEV/sacred-gold-plus/blob/main/BUG-FIXES-1.3.1.md)), added
  "high-flag/Pal Pad protection". Its own notes say this does not resolve every flag reset, and it applies to that
  fork, not to Drayano's original v1.05.
- **TwistedMaro on GBAtemp, May 2026**
  ([thread page 115](https://gbatemp.net/threads/pokemon-sacred-gold-storm-silver.327567/page-115)) posted a manual
  save repair that sets seven Safari arc flags back by hand. That repairs a save; it does not change the ROM.

This patch is a complete fix for Drayano's original Sacred Gold v1.05: it moves all 158 out-of-range flags and all 21
out-of-range variables into unused slots and fixes the 3 duplicate Safari Gate object IDs. It was derived
independently, from Drayano's v1.05 ROM and the pret HeartGold decompilation, without using either of the above.

## Credits

- **Drayano** made Pokémon Sacred Gold. This is a fix on top of his work, not a new hack.
- **Gingerjoe1** diagnosed the bug as an ID clash and made this fix.

Pokémon, HeartGold and related names are trademarks of Nintendo / Creatures Inc. / GAME FREAK inc. This repository
contains no ROM, save, or game assets; the patch only carries the changed values.

## License

The tools in this repository are MIT licensed. See [LICENSE](LICENSE).
