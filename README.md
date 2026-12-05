# Endfield Studio (3D Showcase, NPR Renderer & Combat Sandbox)

Local WebGL (Three.js) + Python toolchain for inspecting and test-playing **Arknights: Endfield** characters, MagicaCloth2 physics, native Unity VFX particles, and 3C locomotion/combat directly from a user's own local game installation.

> **Note on Game Assets**  
> No copyrighted Endfield models, textures, animations, or audio are distributed in this repository. All `assets/` and `cache/` data must be unpacked locally from your own legal copy of the game.

## Features (v52 Baseline)

- **Three.js NPR Character Renderer** (`web/renderer.js`, `web/warfarin_pipeline.js`):
  - Endfield-aligned skin, hair (anisotropic shine & eye-through-hair), cloth iridescence, outline, shadow, and native expression rig blending.
- **MagicaCloth2 Runtime Solver** (`web/magicacloth.js`):
  - Parses extracted MagicaCloth2 cloth/hair spring chains and wind simulation in real time.
- **Unity ParticleSystem / Endfield VFX WebGL Shader Engine** (`web/endfield_vfx.js`):
  - Custom `Additive` / `Multiply` / alpha-routed shader playback driven by Unity prefab hierarchies, UV flow/dissolve distortion, curves, and `SkillData` event timelines.
- **Desktop 3C Locomotion & Combat Sandbox** (`web/controller_3c.js`, `web/app.js`):
  - Cursor-follow & keyboard locomotion (`Shift` sprint), A* pathfinding around courtyard obstacles, SkillData-aligned aiming indicators, and benchmark combat kit for **Jsspsi (`chr_0036_jsspsi`)** with summons (`inkphantom`, `inklong`, `ayao`).
- **On-Demand Local VFS Extractor & Motion Retargeting Backend** (`server.py`, `vfs_pipeline.py`, `export_*.py`):
  - Scans your local `Endfield_Data` directory strictly read-only, indexes operators/props/weapons, extracts `.glb` models, textures, and MagicaCloth2 JSONs on demand, and retargets motion clips cleanly across character skeletons.

## Repository Layout

- `server.py` — HTTP static & motion/VFS API server (`ThreadingHTTPServer`).
- `vfs_pipeline.py` — Read-only Endfield VFS catalog scanner & on-demand operator extractor.
- `export_native_uimodel.py` / `export_operators.py` — Character UIModel glTF 2.0 + MagicaCloth2 + texture exporters.
- `export_endfield_jsspsi.py` / `export_jsspsi_summons.py` / `extract_textures.py` — Combat VFX prefab, summon mesh, `SkillData`, and texture extractors.
- `web/` — Frontend showcase & 3D combat sandbox (`index.html`, `app.js`, `renderer.js`, `endfield_vfx.js`, `controller_3c.js`, `magicacloth.js`, `warfarin_pipeline.js`, `style.css`).

## Local Setup

1. Install Python dependencies (Python 3.11+ recommended):
   ```bash
   pip install -r requirements.txt
   ```
2. Configure your local read-only Endfield game path (`ENDFIELD_GAME_DIR`, or via local extractor config) and extract required local assets under `assets/` / `cache/`.
   *(Note: some legacy helper scripts in this initial baseline still default to local `D:\...` paths — upcoming commits will generalize path discovery and multi-operator combat packs.)*
3. Launch the local server:
   ```bash
   python server.py --port 8891
   ```
4. Open `http://127.0.0.1:8891/?id=chr_0036_jsspsi` in a modern browser.

## License / Disclaimer

This repository contains reverse-engineering visualization and tooling code only. All game intellectual property, character designs, models, animations, and effects belong to Hypergryph / Gryphline.
