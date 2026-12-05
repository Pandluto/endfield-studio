# Endfield Studio (3D Showcase, NPR Renderer & Combat Sandbox)

Local WebGL (Three.js) + Python toolchain for inspecting and test-playing **Arknights: Endfield** characters, MagicaCloth2 physics, native Unity VFX particles, and 3C locomotion/combat directly from a user's own local game installation.

> **Note on Game Assets**  
> No copyrighted Endfield models, textures, animations, or audio are distributed in this repository. All `assets/` and `cache/` data must be unpacked locally from your own legal copy of the game.

## Features (v53 Multi-Operator Combat)

- **Three.js NPR Character Renderer** (`web/renderer.js`, `web/warfarin_pipeline.js`):
  - Endfield-aligned skin, hair (anisotropic shine & eye-through-hair), cloth iridescence, outline, shadow, and native expression rig blending.
- **MagicaCloth2 Runtime Solver** (`web/magicacloth.js`):
  - Parses extracted MagicaCloth2 cloth/hair spring chains and wind simulation in real time.
- **Unity ParticleSystem / Endfield VFX WebGL Shader Engine** (`web/endfield_vfx.js`):
  - Custom `Additive` / `Multiply` / alpha-routed shader playback driven by Unity prefab hierarchies, UV flow/dissolve distortion, curves, and `SkillData` event timelines.
- **Generic Multi-Operator 3C & Combat Sandbox** (`web/controller_3c.js`, `web/renderer.js`, `web/app.js`, `/api/combat/<id>`):
  - Data-driven `combat.json` runtime supporting both telekinetic/summon kits (**Jsspsi / 祀 `chr_0036_jsspsi`**) and hand-held dual-weapon ranged/zone kits (**Tangtang / 汤汤 `chr_0027_tangtang`** with 6★ dual pistols `wpn_pistol_0011_refined`, ACL battle animations, water tornado Q, combo water surge W, and ocean vortex R).
  - Cursor-follow & keyboard locomotion (`Shift` sprint), A* pathfinding around courtyard obstacles, and `SkillData`-aligned aiming indicators.
- **On-Demand Local VFS Extractor & Motion Retargeting Backend** (`server.py`, `vfs_pipeline.py`, `export_operator_combat.py`):
  - Scans your local `Endfield_Data` directory strictly read-only, indexes operators/props/weapons, decodes ACL `AnimationClip`s and `SkillData` timelines, extracts `.glb` models, textures, and MagicaCloth2 JSONs on demand, and serves per-operator motion packs cleanly.

## Repository Layout

- `server.py` — HTTP static, `/api/combat/<id>`, `/combat/<id>/...`, and motion/VFS API server (`ThreadingHTTPServer`).
- `vfs_pipeline.py` — Read-only Endfield VFS catalog scanner & on-demand operator extractor.
- `export_operator_combat.py` — Generic per-operator combat pack exporter (weapon GLBs, ACL battle motions, SkillData timelines, icons, VFX prefabs, and `combat.json`).
- `export_native_uimodel.py` / `export_operators.py` — Character UIModel glTF 2.0 + MagicaCloth2 + texture exporters.
- `export_endfield_jsspsi.py` / `export_jsspsi_summons.py` / `extract_textures.py` — Shared Unity VFX prefab, summon mesh, `SkillData`, and texture extractors.
- `web/` — Frontend showcase & 3D combat sandbox (`index.html`, `app.js`, `renderer.js`, `endfield_vfx.js`, `controller_3c.js`, `magicacloth.js`, `warfarin_pipeline.js`, `style.css`).

## Local Setup

1. Install Python dependencies (Python 3.11+ recommended):
   ```bash
   pip install -r requirements.txt
   ```
2. Configure environment variables pointing to your local game & tooling directories (only needed if paths differ from defaults):
   - `ENDFIELD_GAME_DIR` — Path to local `Endfield_Data`
   - `ENDFIELD_TOOL_DIR` / `ENDFIELD_CFG_CACHE_DIR` — Local VFS unpack helper & `SkillData` cache
   - `ENDFIELD_VFS_PYTHON` — Python executable with `UnityPy` & `brotli`
   - `SI_STUDIO_ROOT` / `THREE_VENDOR_DIR` — Optional local `three.module.js` vendor root
3. Extract an operator combat pack (for example Tangtang):
   ```bash
   python export_operator_combat.py --char chr_0027_tangtang
   ```
4. Launch the local server:
   ```bash
   python server.py --port 8891
   ```
5. Open `http://127.0.0.1:8891/?id=chr_0027_tangtang` or `http://127.0.0.1:8891/?id=chr_0036_jsspsi` in a modern browser.

## License / Disclaimer

This repository contains reverse-engineering visualization and tooling code only. All game intellectual property, character designs, models, animations, and effects belong to Hypergryph / Gryphline.
