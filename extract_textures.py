"""Read-only extraction of chr_0036_jsspsi (祀) native auxiliary Texture2D maps.

Reads directly from Endfield_Data using the local Endfield VFS reader and UnityPy
without modifying any game or reference files. Saves PNG textures and
textures_manifest.json into assets/textures/.

Run with:
    "D:\\Mywork\\终末地特效解包\\.venv\\Scripts\\python.exe" extract_textures.py
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

VFX_TOOL_DIR = Path(r"D:\Mywork\终末地特效解包")
DEFAULT_GAME_DIR = Path(r"D:\Program Files\Hypergryph Launcher\games\Arknights Endfield\Endfield_Data")
STUDIO_DIR = Path(__file__).resolve().parent
OUT_DIR = STUDIO_DIR / "assets" / "textures"

TARGET_TEXTURES: list[tuple[str, str]] = [
    ("body_n", "T_actor_jsspsi_body_01_N"),
    ("face_n", "T_actor_jsspsi_face_01_N"),
    ("face_sdf", "T_actor_common_female_face_03_SDF"),
    ("face_sdf_mask", "T_actor_common_female_face_03_cm_M"),
    ("cloth1_n", "T_actor_jsspsi_cloth_01_N"),
    ("cloth1_p", "T_actor_jsspsi_cloth_01_P"),
    ("cloth1_e", "T_actor_jsspsi_cloth_01_E"),
    ("cloth3_m", "T_actor_jsspsi_cloth_03_M"),
    ("cloth2_n", "T_actor_jsspsi_cloth_02_N"),
    ("cloth2_p", "T_actor_jsspsi_cloth_02_P"),
    ("cloth2_e", "T_actor_jsspsi_cloth_02_E"),
    ("hair_p", "T_actor_jsspsi_hair_01_P"),
    ("hair_hn", "T_actor_jsspsi_hair_01_HN"),
    ("iris_matcap", "T_actor_common_matcap_08_D"),
]


def load_bundle(env, data: bytes, name: str) -> None:
    from decode_endfield_vfs import decode_bundle

    if data.startswith((b"UnityFS\0", b"UnityWeb\0", b"UnityRaw\0")):
        env.load_file(data, name=name)
        return
    for node_name, node_data in decode_bundle(data):
        if env.get_cab(node_name) is None:
            env.load_file(node_data, name=node_name)


def normalize_image(img, is_bc5: bool = False):
    """Ensure every exported PNG is cleanly stored as RGB or RGBA.

    BC5 normal maps only store R and G; UnityPy leaves B=0. Reconstruct
    tangent-space Z into B while keeping R and G bit-identical so both
    standard Three.js normalMap and custom XY-reconstructing shaders work.
    """
    if is_bc5:
        from PIL import Image
        import math

        rgb = img.convert("RGB")
        r_band, g_band, _ = rgb.split()
        r_bytes = r_band.tobytes()
        g_bytes = g_band.tobytes()
        # 256x256 LUT mapping (r, g) -> reconstructed tangent-space Z byte
        lut = bytearray(65536)
        for r in range(256):
            nx = r * (2.0 / 255.0) - 1.0
            nx2 = nx * nx
            row = r << 8
            for g in range(256):
                ny = g * (2.0 / 255.0) - 1.0
                z2 = 1.0 - nx2 - ny * ny
                nz = math.sqrt(z2) if z2 > 0.0 else 0.0
                lut[row | g] = int(round((nz * 0.5 + 0.5) * 255.0))
        b_bytes = bytes(lut[(r << 8) | g] for r, g in zip(r_bytes, g_bytes))
        b_band = Image.frombytes("L", rgb.size, b_bytes)
        return Image.merge("RGB", (r_band, g_band, b_band))
    if img.mode in ("RGB", "RGBA"):
        return img
    if img.mode in ("LA", "PA") or (img.mode == "P" and "transparency" in img.info):
        return img.convert("RGBA")
    return img.convert("RGB")


def extract_all(game_dir: Path, out_dir: Path) -> dict:
    if str(VFX_TOOL_DIR) not in sys.path:
        sys.path.insert(0, str(VFX_TOOL_DIR))

    import UnityPy
    from UnityPy.enums import TextureFormat
    from game_files import Game

    out_dir.mkdir(parents=True, exist_ok=True)
    game = Game(game_dir)
    manifest = game.manifest()

    wanted_by_lower = {tex_name.lower(): (slot, tex_name) for slot, tex_name in TARGET_TEXTURES}
    bundle_to_targets: dict[int, list[tuple[str, str, str]]] = {}

    for asset in manifest.scan():
        low = asset.path.lower()
        stem = low.rsplit("/", 1)[-1].rsplit(".", 1)[0]
        if stem in wanted_by_lower:
            slot, canonical_name = wanted_by_lower[stem]
            bundle_to_targets.setdefault(asset.bundle, []).append((slot, canonical_name, asset.path))

    maps: dict[str, str | None] = {slot: None for slot, _ in TARGET_TEXTURES}
    sizes: dict[str, list[int] | None] = {slot: None for slot, _ in TARGET_TEXTURES}
    details: dict[str, dict] = {}

    for bundle_id, items in sorted(bundle_to_targets.items()):
        bundle_name, deps = manifest.bundle(bundle_id)
        env = UnityPy.Environment()
        load_bundle(env, game.bundle(bundle_name), bundle_name)
        for dep_id in deps:
            dep_name, _ = manifest.bundle(dep_id)
            try:
                load_bundle(env, game.bundle(dep_name), dep_name)
            except Exception:
                pass

        # Index all Texture2D objects in the loaded environment by lowercase name
        tex_objects = {}
        for obj in env.objects:
            if obj.type.name != "Texture2D":
                continue
            try:
                name = obj.peek_name()
            except Exception:
                continue
            if name:
                tex_objects[name.lower()] = obj

        for slot, canonical_name, asset_path in items:
            obj = tex_objects.get(canonical_name.lower())
            if obj is None:
                print(f"[WARN] {slot} ({canonical_name}): Texture2D not found in bundle {bundle_name}")
                continue
            try:
                tex = obj.parse_as_object()
                fmt_name = TextureFormat(tex.m_TextureFormat).name
                raw_img = tex.image
                if raw_img is None:
                    raise ValueError("tex.image returned None")
                raw_mode = raw_img.mode
                img = normalize_image(raw_img, is_bc5=(tex.m_TextureFormat == TextureFormat.BC5))
                out_file = out_dir / f"{canonical_name}.png"
                img.save(out_file, format="PNG")
                maps[slot] = f"/textures/{canonical_name}.png"
                sizes[slot] = [img.width, img.height]
                details[slot] = {
                    "name": canonical_name,
                    "source": asset_path,
                    "format": fmt_name,
                    "raw_mode": raw_mode,
                    "saved_mode": img.mode,
                    "width": img.width,
                    "height": img.height,
                    "bytes": out_file.stat().st_size,
                }
                print(
                    f"[OK]   {slot:14s} -> {out_file.name:38s} "
                    f"{img.width}x{img.height} ({fmt_name}, {raw_mode}->{img.mode}, "
                    f"{out_file.stat().st_size // 1024} KB)"
                )
            except Exception as exc:
                print(f"[ERR]  {slot} ({canonical_name}): {exc}")

    manifest_doc = {
        "maps": maps,
        "sizes": sizes,
    }
    manifest_path = out_dir / "textures_manifest.json"
    manifest_path.write_text(json.dumps(manifest_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\nWrote {manifest_path} ({sum(1 for v in maps.values() if v)}/{len(TARGET_TEXTURES)} extracted)")
    return {"manifest": manifest_doc, "details": details}


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract chr_0036_jsspsi auxiliary textures from Endfield_Data")
    parser.add_argument("--game-dir", type=Path, default=DEFAULT_GAME_DIR)
    parser.add_argument("--out-dir", type=Path, default=OUT_DIR)
    args = parser.parse_args()
    extract_all(args.game_dir, args.out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
