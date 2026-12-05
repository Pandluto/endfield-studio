"""Standalone backend server for chr_0036_jsspsi (祀) Studio.

Serves static studio web files, Three.js vendor modules, the read-only GLB model,
extracted native auxiliary textures, and pure-Python retargeted motion clips
(body 596-bone calibrated retargeting + subdivided E-hair retargeting) with
on-disk caching.

Strictly read-only on all Endfield / si-blender source files.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import struct
import subprocess
import sys
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import numpy as np
from scipy.spatial.transform import Rotation

# ---------------------------------------------------------------------------
# Paths (strictly READ-ONLY outside STUDIO_DIR)
# ---------------------------------------------------------------------------
STUDIO_DIR = Path(__file__).resolve().parent
WEB_DIR = STUDIO_DIR / "web"
TEXTURES_DIR = STUDIO_DIR / "assets" / "textures"
MODELS_DIR = STUDIO_DIR / "assets" / "models"
PHYSICS_DIR = STUDIO_DIR / "assets" / "physics"
COMBAT_DIR = STUDIO_DIR / "assets" / "combat"
PHYSICS_PATH = PHYSICS_DIR / "jsspsi_magicacloth.json"
NATIVE_MODEL_GLB_PATH = MODELS_DIR / "chr_0036_jsspsi_uimodel.glb"
CACHE_DIR = STUDIO_DIR / "cache" / "motions"
NATIVE_CACHE_DIR = STUDIO_DIR / "cache" / "native_motions"
EXPR_CACHE_DIR = STUDIO_DIR / "cache" / "native_expressions"
OPERATORS_CACHE_DIR = STUDIO_DIR / "cache" / "operators"
PORTRAITS_CACHE_DIR = STUDIO_DIR / "cache" / "portraits"
CATALOG_CACHE_PATH = STUDIO_DIR / "cache" / "operators_catalog.json"
FULL_CATALOG_CACHE_PATH = STUDIO_DIR / "cache" / "catalog.json"
VFS_PIPELINE_SCRIPT = STUDIO_DIR / "vfs_pipeline.py"
VFS_PYTHON_EXE = Path(os.environ.get("ENDFIELD_VFS_PYTHON", r"D:\Mywork\终末地特效解包\.venv\Scripts\python.exe"))

DEFAULT_MODEL_ID = "chr_0036_jsspsi"
SOURCE_BIP_HEIGHT = 0.9459277

OPERATORS_CATALOG: list[dict] = [
    {
        "id": "chr_0036_jsspsi",
        "nameZh": "祀",
        "nameEn": "Jsspsi (Si)",
        "tagZh": "少女 · 基准复刻",
        "tagEn": "Girl · Benchmark",
        "bodyType": "girl",
        "glbFile": "chr_0036_jsspsi_uimodel.glb",
        "metaFile": "chr_0036_jsspsi_meta.json",
        "manifestFile": "native_manifest.json",
        "physicsFile": "jsspsi_magicacloth.json",
        "defaultMotion": "si_158",
    },
    {
        "id": "chr_0002_endminm",
        "nameZh": "管理员（男）",
        "nameEn": "Endministrator (M)",
        "tagZh": "少年 · 物理轮廓",
        "tagEn": "Boy · Coat & Outline",
        "bodyType": "boy",
        "glbFile": "chr_0002_endminm_uimodel.glb",
        "metaFile": "chr_0002_endminm_meta.json",
        "manifestFile": "native_manifest_chr_0002_endminm.json",
        "physicsFile": "chr_0002_endminm_magicacloth.json",
        "defaultMotion": "common_330",
    },
    {
        "id": "chr_0004_pelica",
        "nameZh": "佩丽卡",
        "nameEn": "Perlica",
        "tagZh": "黑丝 · 透肤着色",
        "tagEn": "Silk Stockings",
        "bodyType": "girl",
        "glbFile": "chr_0004_pelica_uimodel.glb",
        "metaFile": "chr_0004_pelica_meta.json",
        "manifestFile": "native_manifest_chr_0004_pelica.json",
        "physicsFile": "chr_0004_pelica_magicacloth.json",
        "defaultMotion": "common_330",
    },
    {
        "id": "chr_0016_laevat",
        "nameZh": "莱万汀",
        "nameEn": "Laevatain",
        "tagZh": "成女 · VFX特效/Rim",
        "tagEn": "Lady · VFXSpecial & Rim",
        "bodyType": "lady",
        "glbFile": "chr_0016_laevat_uimodel.glb",
        "metaFile": "chr_0016_laevat_meta.json",
        "manifestFile": "native_manifest_chr_0016_laevat.json",
        "physicsFile": "chr_0016_laevat_magicacloth.json",
        "defaultMotion": "common_330",
    },
    {
        "id": "chr_0017_yvonne",
        "nameZh": "伊冯",
        "nameEn": "Yvonne",
        "tagZh": "虹彩清漆 · 透明材质",
        "tagEn": "ClearCoat · Translucent",
        "bodyType": "girl",
        "glbFile": "chr_0017_yvonne_uimodel.glb",
        "metaFile": "chr_0017_yvonne_meta.json",
        "manifestFile": "native_manifest_chr_0017_yvonne.json",
        "physicsFile": "chr_0017_yvonne_magicacloth.json",
        "defaultMotion": "common_330",
    },
    {
        "id": "chr_0026_lastrite",
        "nameZh": "别礼",
        "nameEn": "Last Rite",
        "tagZh": "视差披风 · 灰丝清漆",
        "tagEn": "Parallax · Stockings",
        "bodyType": "girl",
        "glbFile": "chr_0026_lastrite_uimodel.glb",
        "metaFile": "chr_0026_lastrite_meta.json",
        "manifestFile": "native_manifest_chr_0026_lastrite.json",
        "physicsFile": "chr_0026_lastrite_magicacloth.json",
        "defaultMotion": "common_330",
    },
]

SI_STUDIO_ROOT = Path(os.environ.get("SI_STUDIO_ROOT", r"D:\Mywork\si-blender\si-studio"))
VENDOR_THREE_DIR = Path(os.environ.get("THREE_VENDOR_DIR", str(SI_STUDIO_ROOT / "apps" / "resource-explorer" / "vendor" / "three")))
MODEL_GLB_PATH = NATIVE_MODEL_GLB_PATH if NATIVE_MODEL_GLB_PATH.is_file() else (SI_STUDIO_ROOT / "apps" / "resource-explorer" / "native-assets" / "si-outfit-v2.glb")
MOTIONS_DIR = SI_STUDIO_ROOT / "assets" / "motions"
CATALOG_PATH = MOTIONS_DIR / "catalog.json"
ADAPTER_PATH = SI_STUDIO_ROOT / "assets" / "characters" / "si" / "adapter.json"
SKELETON_596_PATH = MOTIONS_DIR / "skeletons" / "si-native-596.json"
ANNOTATIONS_DIR = MOTIONS_DIR / "annotations"
FACE_SUPPORT_DIR = SI_STUDIO_ROOT / "outputs" / "resource-explorer" / "native-face-support"

MOTIONS_3C_DIR = STUDIO_DIR / "assets" / "motions_3c"
MOTIONS_3C_CATALOG_PATH = MOTIONS_3C_DIR / "catalog_3c.json"
CACHE_VERSION = 5
DEFAULT_MOTION_ID = "si_158"  # A_actor_jsspsi_ui_overview_loop_01 (2.50s, seamless UI idle loop)

OPERATOR_DEFAULT_MOTIONS: dict[str, str] = {
    "chr_0036_jsspsi": "si_158",
    "chr_0027_tangtang": "tt_relax",
}

FEATURED_IDS: list[str] = [
    "si_158",      # 角色界面展示待机｜循环
    "3c_idle",     # 常态站立待机（3C引擎）｜循环
    "3c_walk",     # 游戏引擎走路｜循环 (3C)
    "3c_run",      # 游戏引擎奔跑｜循环 (3C)
    "3c_sprint",   # 游戏引擎冲刺｜循环 (3C)
    "3c_dash",     # 疾跑突进闪避 (3C引擎)
    "si_159",      # 角色界面入场展示｜开始
    "si_157",      # 抽卡出场
    "si_068",      # 站立待机｜循环
    "si_038",      # 挥手
    "si_034",      # 傲娇式回应
    "si_059",      # 端庄｜循环
    "si_124",      # 面对相机的角色表演
    "si_125",      # 收礼互动
    "si_123",      # 招呼互动
    "si_005",      # 普攻1
    "si_014",      # 技能1
    "si_012",      # 连携技
    "si_017",      # 终结技
    "si_090",      # 边走边说｜循环
]

COMMON_FEATURED_IDS: list[str] = [
    "3c_idle",
    "3c_walk",
    "3c_run",
    "3c_sprint",
    "3c_dash",
    "common_330",  # idle_loop
    "common_331",  # idle_to_battle
    "common_003",  # battle_dodge_b_l
    "common_004",  # battle_step_l
    "common_005",  # battle_step_r
    "common_353",  # interact_check_end_like
    "common_358",  # interact_cooking
    "common_376",  # interact_sit_loop
    "common_379",  # interact_tap
    "common_341",  # interact_call
    "common_389",  # interact_watch_loop
    "common_391",  # interact_zipline_loop
]

CATEGORY_SPECS: list[tuple[str, str, str]] = [
    ("featured_menu", "菜单 / 精选", "Menu / Featured"),
    ("combat", "战斗", "Battle"),
    ("movement", "移动", "Movement"),
    ("interact", "姿势 / 互动", "Poses"),
    ("dialog", "剧情 / 对话", "Dialogue"),
]

MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
    ".bin": "application/octet-stream",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
}

NO_CACHE_EXTS = {".html", ".htm", ".js", ".mjs", ".css", ".json"}

# Hair retargeting constants (proven geometry from hair_retarget.py)
HAIR_MIRROR = np.diag([-1.0, 1.0, 1.0])
HAIR_POSITION_TOLERANCE = 5e-5
HAIR_ANIMATED_TRANSLATION_TOLERANCE = 2e-5
HAIR_TARGET_NAMES = [f"{side}_hairE_jnt{i}" for side in ("L", "R") for i in range(1, 18)]
HAIR_ROOT_NAMES = ["L_hairE_jnt1", "R_hairE_jnt1"]


class UnsupportedMotion(ValueError):
    """Motion cannot be retargeted cleanly."""


class UnsupportedHairMotion(ValueError):
    """Source clip hair uses unsupported scale or non-root translation."""


# ---------------------------------------------------------------------------
# Pure-Python Retargeting Engine (ported from library_motion.py & hair_retarget.py)
# ---------------------------------------------------------------------------
def _hemisphere_continuity(values: np.ndarray) -> np.ndarray:
    """Choose consistent adjacent quaternion signs without a Python frame loop."""
    if len(values) > 1:
        dots = np.sum(values[1:] * values[:-1], axis=-1)
        signs = np.cumprod(np.where(dots < 0.0, -1.0, 1.0), axis=0)
        values[1:] *= signs[..., None]
    return values


def _read_glb_json(glb_path: Path) -> dict:
    with glb_path.open("rb") as stream:
        header = stream.read(20)
        if len(header) != 20:
            raise ValueError(f"Incomplete GLB header: {glb_path}")
        magic, version, total, length, chunk = struct.unpack("<4sIIII", header)
        if magic != b"glTF" or version != 2 or chunk != 0x4E4F534A:
            raise ValueError(f"Invalid GLB header: {glb_path}")
        if total != glb_path.stat().st_size:
            raise ValueError(f"Truncated GLB file: {glb_path}")
        return json.loads(stream.read(length))


def _target_rest_hierarchy(gltf_doc: dict):
    nodes = gltf_doc["nodes"]
    joints = sorted({i for skin in gltf_doc["skins"] for i in skin["joints"]})
    name_to_idx: dict[str, int] = {}
    for idx in joints:
        name = nodes[idx]["name"]
        if name in name_to_idx:
            raise ValueError(f"Duplicate target joint name: {name}")
        name_to_idx[name] = idx
    parents: dict[int, int] = {}
    for idx, node in enumerate(nodes):
        for child in node.get("children", []):
            parents[child] = idx
    world_cache: dict[int, np.ndarray] = {}

    def world(idx: int) -> np.ndarray:
        if idx in world_cache:
            return world_cache[idx]
        node = nodes[idx]
        if "matrix" in node:
            local = np.asarray(node["matrix"], dtype=float).reshape(4, 4).T
        else:
            local = np.eye(4)
            local[:3, :3] = Rotation.from_quat(node.get("rotation", [0.0, 0.0, 0.0, 1.0])).as_matrix()
            local[:3, :3] *= node.get("scale", [1.0, 1.0, 1.0])
            local[:3, 3] = node.get("translation", [0.0, 0.0, 0.0])
        world_cache[idx] = world(parents[idx]) @ local if idx in parents else local
        return world_cache[idx]

    return name_to_idx, parents, world


def _classify_motion(row: dict) -> str:
    low = row["name"].lower()
    if row["id"] in ("si_158", "si_159", "si_157", "si_068", "common_330"):
        return "featured_menu"
    if any(k in low for k in ("_ui_", "gacha", "overview", "standby")):
        return "featured_menu"
    if any(k in low for k in (
        "battle", "attack", "skill", "combo", "ult", "dead", "stun",
        "blown", "dodge", "bow_attack", "hit",
    )):
        return "combat"
    if any(k in low for k in (
        "walk", "run", "sprint", "jump", "turn", "step", "land",
        "zipline", "rope", "climb", "swim", "panicrun",
    )):
        return "movement"
    if any(k in low for k in (
        "interact", "camera", "gift", "call", "cook", "collect", "pickup",
        "operate", "check", "touch", "throw", "tap", "watch", "wave",
        "bow", "cheer", "serving", "receivemoney", "fishing", "play",
        "sit", "shelter", "exert", "grab", "bomb", "drown", "eat",
    )):
        return "interact"
    if "idle" in low and "dialog" not in low:
        return "featured_menu"
    return "dialog"


def _read_annotation_title(row: dict) -> str:
    lib = row.get("library", "si")
    ann_path = ANNOTATIONS_DIR / lib / f"{row['id']}.txt"
    if ann_path.is_file():
        try:
            with ann_path.open("r", encoding="utf-8-sig") as fh:
                first_line = fh.readline().strip()
            if first_line:
                return first_line
        except Exception:
            pass
    # Fallback: readable title from clip name
    name = row["name"]
    for prefix in ("A_actor_jsspsi_", "a_actor_jsspsi_", "a_actor_girl_", "A_actor_girl_", "a_actor_tangtang_", "A_actor_tangtang_"):
        if name.startswith(prefix):
            name = name[len(prefix):]
            break
    return name.replace("_", " ")


def _motion_title_en(row: dict) -> str:
    if row.get("titleEn"):
        return str(row["titleEn"])
    name = str(row.get("name") or row.get("id") or "")
    for prefix in ("A_actor_jsspsi_", "a_actor_jsspsi_", "a_actor_girl_", "A_actor_girl_", "a_actor_tangtang_", "A_actor_tangtang_"):
        if name.startswith(prefix):
            name = name[len(prefix):]
            break
    return name.replace("_", " ")


class MotionEngine:
    """Thread-safe catalog loader, retargeter, and disk cache."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._clip_locks: dict[str, threading.Lock] = {}
        self._clip_locks_guard = threading.Lock()

        CACHE_DIR.mkdir(parents=True, exist_ok=True)

        # Load static rig & adapter assets once (strictly read-only)
        self._skeleton = json.loads(SKELETON_596_PATH.read_text(encoding="utf-8"))
        self._skeleton_count = len(self._skeleton["parents"])
        if self._skeleton_count != 596:
            raise RuntimeError(f"Expected 596-bone skeleton, got {self._skeleton_count}")
        self._source_short = {
            path.rsplit("/", 1)[-1]: idx for idx, path in enumerate(self._skeleton["paths"])
        }
        self._source_parents = list(map(int, self._skeleton["parents"]))
        self._source_rest_positions = np.asarray(self._skeleton["local_positions"], dtype=np.float64)
        self._source_rest_rotations = np.asarray(self._skeleton["local_rotations"], dtype=np.float64)

        # Precompute topological order for source FK once
        self._source_fk_order: list[int] = []
        visited: set[int] = set()

        def _visit_src(idx: int) -> None:
            if idx in visited:
                return
            p = self._source_parents[idx]
            if p >= 0:
                _visit_src(p)
            visited.add(idx)
            self._source_fk_order.append(idx)

        for i in range(self._skeleton_count):
            _visit_src(i)

        # Load frozen Si adapter calibration once
        adapter = json.loads(ADAPTER_PATH.read_text(encoding="utf-8"))
        self._adapter = adapter
        self._mapped_names = list(adapter["mapping"])
        self._mapping = adapter["mapping"]
        self._name_index = {n: i for i, n in enumerate(self._mapped_names)}
        self._core = set(adapter["core"])
        self._conversion = np.asarray(adapter["coordinate_conversion"], dtype=np.float64)
        self._rest = {n: np.asarray(m, dtype=np.float64) for n, m in adapter["rest"].items()}
        self._source_rest_rot = {
            n: np.asarray(m, dtype=np.float64) for n, m in adapter["source_rest_rotations"].items()
        }
        self._calibration = {
            n: np.asarray(m, dtype=np.float64)[:3, :3] for n, m in adapter["calibration"].items()
        }
        self._scale_ratio = float(adapter["scale_ratio"])
        self._target_hip = np.asarray(adapter["target_hip"], dtype=np.float64)
        self._source_hip = np.asarray(adapter["source_hip"], dtype=np.float64)
        self._center_rest_inv_T = np.linalg.inv(self._rest["センター"][:3, :3]).T

        needed = set(self._mapped_names) | {"センター", "全ての親", "左足D", "右足D"}
        for name in list(needed):
            parent = adapter["parents"][name]
            while parent:
                needed.add(parent)
                parent = adapter["parents"][parent]
        self._target_order: list[tuple[str, str | None, np.ndarray]] = []
        for name in adapter["order"]:
            if name not in needed:
                continue
            parent = adapter["parents"][name]
            relative = np.linalg.inv(self._rest[parent]) @ self._rest[name] if parent else self._rest[name]
            self._target_order.append((name, parent, relative))

        # Load target GLB skeleton header once (prefer native uimodel GLB)
        self._native_mode = NATIVE_MODEL_GLB_PATH.is_file()
        self._gltf = _read_glb_json(MODEL_GLB_PATH)
        self._all_gltf_nodes = {n["name"]: n for n in self._gltf["nodes"] if "name" in n}
        if not self._native_mode:
            joints = {i for skin in self._gltf["skins"] for i in skin["joints"]}
            self._target_nodes = {self._gltf["nodes"][i]["name"]: self._gltf["nodes"][i] for i in joints}
            self._target_name_to_idx, self._target_parents, self._target_world = _target_rest_hierarchy(self._gltf)
        else:
            self._target_nodes = self._all_gltf_nodes
            self._target_name_to_idx, self._target_parents, self._target_world = {}, {}, {}

        # Map 596 skeleton indices directly to glTF node names for 1:1 native playback
        self._native_bone_indices: list[tuple[int, str]] = []
        self._native_always_bones: set[str] = {
            "Root", "Bip001", "Bip001_Pelvis", "Bip001_Spine", "Bip001_Spine1", "Bip001_Spine2",
            "Bip001_Neck", "Bip001_Head", "Bip001_L_Clavicle", "Bip001_L_UpperArm", "Bip001_L_Forearm",
            "Bip001_L_Hand", "Bip001_R_Clavicle", "Bip001_R_UpperArm", "Bip001_R_Forearm", "Bip001_R_Hand",
            "Bip001_L_Thigh", "Bip001_L_Calf", "Bip001_L_Foot", "Bip001_L_Toe0",
            "Bip001_R_Thigh", "Bip001_R_Calf", "Bip001_R_Foot", "Bip001_R_Toe0",
        }
        for idx, path in enumerate(self._skeleton["paths"]):
            short_name = path.rsplit("/", 1)[-1]
            if short_name and short_name in self._all_gltf_nodes:
                self._native_bone_indices.append((idx, short_name))

        # Index VFS 1-to-1 operator catalog (scanning Endfield manifest cleanly without bulk-extracting)
        self._models: dict[str, dict] = {}
        self._models_public: list[dict] = []
        self._models_public_by_id: dict[str, dict] = {}
        self._catalog_by_id: dict[str, dict] = {}
        self._full_catalog: dict = {}
        self._full_models_by_id: dict[str, dict] = {}
        self._full_summaries: dict[str, dict] = {}
        self._ensure_locks: dict[str, threading.Lock] = {}
        self._portrait_lock = threading.Lock()
        self._index_all_operators()
        self._load_full_catalog()

        # Load playable catalog (+ local game-controller 3C locomotion clips if extracted)
        raw_catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
        self._rows: dict[str, dict] = {}
        self._catalog_items: list[dict] = []
        if MOTIONS_3C_CATALOG_PATH.is_file():
            try:
                rows_3c = json.loads(MOTIONS_3C_CATALOG_PATH.read_text(encoding="utf-8"))
                for row in rows_3c:
                    mid = row["id"]
                    data_path = STUDIO_DIR / "assets" / row["data"]
                    if not data_path.is_file():
                        continue
                    row = {**row, "absDataPath": str(data_path)}
                    item = {
                        "id": mid,
                        "name": row["name"],
                        "title": row["title"],
                        "titleZh": row["title"],
                        "titleEn": _motion_title_en(row),
                        "category": row["category"],
                        "duration": round(float(row["duration"]), 4),
                        "frames": int(row["frames"]),
                        "fps": round(float(row.get("fps", 60.0)), 3),
                        "sizeBytes": data_path.stat().st_size,
                        "loop": bool(row.get("loop", True)),
                        "playable": True,
                        "source": "3c",
                    }
                    self._rows[mid] = row
                    self._catalog_items.append(item)
            except Exception as exc:
                sys.stderr.write(f"[3C] failed reading {MOTIONS_3C_CATALOG_PATH}: {exc}\n")

        for row in raw_catalog:
            mid = row["id"]
            if row.get("role") not in {"body", "body_shared", "original_preserved"}:
                continue
            if mid in {"common_399", "common_400"}:
                continue
            if row.get("skeleton") != "skeletons/si-native-596.json":
                continue
            data_path = MOTIONS_DIR / row["data"]
            if not data_path.is_file():
                continue
            frames = int(row.get("frames", 0))
            duration = float(row.get("duration", 0.0))
            if frames < 2 or duration <= 0.0:
                continue

            title = _read_annotation_title(row)
            category = _classify_motion(row)
            loop = ("_loop" in row["name"].lower()) or ("｜循环" in title)
            size_bytes = data_path.stat().st_size
            item = {
                "id": mid,
                "name": row["name"],
                "title": title,
                "titleZh": title,
                "titleEn": _motion_title_en(row),
                "category": category,
                "duration": round(duration, 4),
                "frames": frames,
                "fps": round(float(row.get("fps", 60.0)), 3),
                "sizeBytes": size_bytes,
                "loop": loop,
                "playable": True,
                "source": "jsspsi" if (row.get("library") == "si" or mid.startswith("si_")) else "common",
            }
            self._rows[mid] = row
            self._catalog_items.append(item)

        self._items_by_id = {item["id"]: item for item in self._catalog_items}
        self._combat_packs: dict[str, dict] = {}
        self._combat_motion_packs: dict[str, dict] = {}
        self._load_combat_packs()
        self._motions_responses: dict[str, dict] = {}
        self._motions_response = self._build_motions_response(DEFAULT_MODEL_ID)

    def _load_combat_packs(self) -> None:
        if not COMBAT_DIR.is_dir():
            return
        for op_dir in sorted(COMBAT_DIR.iterdir()):
            if not op_dir.is_dir():
                continue
            cid = op_dir.name
            cfg_path = op_dir / "combat.json"
            if cfg_path.is_file():
                try:
                    self._combat_packs[cid] = json.loads(cfg_path.read_text(encoding="utf-8"))
                except Exception as exc:
                    sys.stderr.write(f"[COMBAT] failed reading {cfg_path}: {exc}\n")
            mot_dir = op_dir / "motions"
            skel_path = mot_dir / "skeleton.json"
            cat_path = mot_dir / "catalog.json"
            if skel_path.is_file() and cat_path.is_file():
                try:
                    skel = json.loads(skel_path.read_text(encoding="utf-8"))
                    rows_raw = json.loads(cat_path.read_text(encoding="utf-8"))
                    rows_by_id: dict[str, dict] = {}
                    items_by_id: dict[str, dict] = {}
                    items_list: list[dict] = []
                    for row in rows_raw:
                        mid = row["id"]
                        npz_p = mot_dir / row["data"]
                        if not npz_p.is_file():
                            continue
                        rows_by_id[mid] = {**row, "absDataPath": str(npz_p)}
                        item = {
                            "id": mid,
                            "name": row.get("name", mid),
                            "title": row.get("title", mid),
                            "titleZh": row.get("title", mid),
                            "titleEn": _motion_title_en(row),
                            "category": row.get("category", "battle"),
                            "duration": round(float(row.get("duration", 1.0)), 4),
                            "frames": int(row.get("frames", 2)),
                            "fps": round(float(row.get("fps", 30.0)), 3),
                            "sizeBytes": npz_p.stat().st_size,
                            "loop": bool(row.get("loop", False)),
                            "playable": True,
                            "source": "operator",
                        }
                        items_by_id[mid] = item
                        items_list.append(item)
                    self._combat_motion_packs[cid] = {
                        "skeleton": skel,
                        "count": len(skel["paths"]),
                        "rest_p": np.asarray(skel["local_positions"], dtype=np.float64),
                        "rest_r": np.asarray(skel["local_rotations"], dtype=np.float64),
                        "rows": rows_by_id,
                        "items": items_by_id,
                        "items_list": items_list,
                    }
                except Exception as exc:
                    sys.stderr.write(f"[COMBAT] failed reading motions for {cid}: {exc}\n")

    def _combat_asset_url(self, cid: str, raw_url: str | None) -> str | None:
        if not raw_url:
            return raw_url
        prefix = f"/combat/{cid}/"
        if raw_url.startswith(prefix):
            rel = raw_url[len(prefix):].split("?", 1)[0]
            fpath = COMBAT_DIR / cid / rel
            if fpath.is_file():
                return f"{prefix}{rel}?v={CACHE_VERSION}-{int(fpath.stat().st_mtime)}"
        return raw_url

    def get_combat_profile(self, model_id: str) -> dict | None:
        cid = (model_id or "").strip()
        raw = self._combat_packs.get(cid)
        if raw is None:
            return None
        profile = json.loads(json.dumps(raw))
        weapons = profile.get("weapons") or {}
        for slot in ("main", "offhand"):
            w = weapons.get(slot)
            if isinstance(w, dict) and w.get("url"):
                w["url"] = self._combat_asset_url(cid, w["url"])
        icons = profile.get("icons") or {}
        for k, v in list(icons.items()):
            if isinstance(v, str):
                icons[k] = self._combat_asset_url(cid, v)
        return profile

    def _load_vfs_catalog(self) -> list[dict]:
        legacy_by_id = {e["id"]: e for e in OPERATORS_CATALOG}
        if VFS_PIPELINE_SCRIPT.is_file() and VFS_PYTHON_EXE.is_file():
            need_scan = not CATALOG_CACHE_PATH.is_file()
            if not need_scan:
                try:
                    cached = json.loads(CATALOG_CACHE_PATH.read_text(encoding="utf-8"))
                    if not cached.get("operators"):
                        need_scan = True
                except Exception:
                    need_scan = True
            if need_scan:
                try:
                    subprocess.run(
                        [str(VFS_PYTHON_EXE), "-B", str(VFS_PIPELINE_SCRIPT), "scan"],
                        check=True,
                        capture_output=True,
                        text=True,
                    )
                except Exception as exc:
                    sys.stderr.write(f"[VFS] catalog scan skipped ({exc}), using cached/legacy entries\n")

        if CATALOG_CACHE_PATH.is_file():
            try:
                data = json.loads(CATALOG_CACHE_PATH.read_text(encoding="utf-8"))
                ops = data.get("operators", [])
                if ops:
                    merged: list[dict] = []
                    for o in ops:
                        cid = o["id"]
                        leg = legacy_by_id.get(cid, {})
                        merged.append({
                            **o,
                            "nameZh": leg.get("nameZh") or o.get("nameZh", cid),
                            "nameEn": leg.get("nameEn") or o.get("nameEn", cid),
                            "tagZh": leg.get("tagZh") or o.get("tagZh", ""),
                            "tagEn": leg.get("tagEn") or o.get("tagEn", ""),
                            "bodyType": leg.get("bodyType") or o.get("bodyType", "girl"),
                            "glbFile": leg.get("glbFile") or f"{cid}_uimodel.glb",
                            "metaFile": leg.get("metaFile") or f"{cid}_meta.json",
                            "manifestFile": leg.get("manifestFile") or f"native_manifest_{cid}.json",
                            "physicsFile": leg.get("physicsFile") or f"{cid}_magicacloth.json",
                            "defaultMotion": OPERATOR_DEFAULT_MOTIONS.get(cid) or leg.get("defaultMotion") or ("si_158" if cid == DEFAULT_MODEL_ID else "common_330"),
                        })
                    return merged
            except Exception as exc:
                sys.stderr.write(f"[VFS] failed reading {CATALOG_CACHE_PATH}: {exc}\n")

        return [
            {
                **e,
                "element": "",
                "weapon": "",
                "rarity": 6 if e["id"] == DEFAULT_MODEL_ID else 5,
            }
            for e in OPERATORS_CATALOG
        ]

    def _resolve_operator_files(self, entry: dict) -> tuple[str, Path, Path, Path, Path]:
        mid_op = entry["id"]
        bundled_glb = MODELS_DIR / entry["glbFile"]
        if bundled_glb.is_file():
            return (
                "bundled",
                bundled_glb,
                MODELS_DIR / entry["metaFile"],
                TEXTURES_DIR / entry["manifestFile"],
                PHYSICS_DIR / entry["physicsFile"],
            )
        cdir = OPERATORS_CACHE_DIR / mid_op
        return (
            "vfs_cached" if (cdir / "uimodel.glb").is_file() else "vfs",
            cdir / "uimodel.glb",
            cdir / "meta.json",
            cdir / "manifest.json",
            cdir / "magicacloth.json",
        )

    def _register_loaded_operator(self, entry: dict, source: str, glb_path: Path, meta_path: Path, physics_path: Path) -> dict:
        mid_op = entry["id"]
        if mid_op == DEFAULT_MODEL_ID and self._native_mode:
            nodes_by_name = self._all_gltf_nodes
            native_indices = list(self._native_bone_indices)
        else:
            g_hdr = _read_glb_json(glb_path)
            nodes_by_name = {n["name"]: n for n in g_hdr.get("nodes", []) if "name" in n}
            native_indices = []
            for idx, path in enumerate(self._skeleton["paths"]):
                short_name = path.rsplit("/", 1)[-1]
                if short_name and short_name in nodes_by_name:
                    native_indices.append((idx, short_name))

        meta_data = {}
        if meta_path.is_file():
            try:
                meta_data = json.loads(meta_path.read_text(encoding="utf-8"))
            except Exception:
                meta_data = {}

        bip_node = nodes_by_name.get("Bip001", {})
        bip_tr = bip_node.get("translation", [0.0, SOURCE_BIP_HEIGHT, 0.0])
        bip_height = float(meta_data.get("bipHeight") or bip_tr[1] or SOURCE_BIP_HEIGHT)
        body_type = meta_data.get("bodyType") or entry.get("bodyType", "girl")
        rest_translations = {
            bname: np.asarray(nd.get("translation", [0.0, 0.0, 0.0]), dtype=np.float64)
            for bname, nd in nodes_by_name.items()
        }

        has_physics = physics_path.is_file()
        pub = self._models_public_by_id[mid_op]
        pub["cached"] = True
        pub["source"] = source
        pub["bodyType"] = body_type
        pub["bipHeight"] = round(bip_height, 4)
        pub["physicsUrl"] = f"/physics/{entry['physicsFile']}" if has_physics else None
        pub["volume"] = meta_data.get("volume", pub.get("volume", {}))

        self._models[mid_op] = {
            **pub,
            "nodes_by_name": nodes_by_name,
            "native_indices": native_indices,
            "rest_translations": rest_translations,
        }
        return dict(pub)

    def _index_all_operators(self) -> None:
        catalog = self._load_vfs_catalog()
        for entry in catalog:
            mid_op = entry["id"]
            self._catalog_by_id[mid_op] = entry
            self._ensure_locks.setdefault(mid_op, threading.Lock())
            source, glb_path, meta_path, _manifest_path, physics_path = self._resolve_operator_files(entry)
            is_ready = glb_path.is_file()
            pub = {
                "id": mid_op,
                "nameZh": entry.get("nameZh", mid_op),
                "nameEn": entry.get("nameEn", mid_op),
                "tagZh": entry.get("tagZh", ""),
                "tagEn": entry.get("tagEn", ""),
                "element": entry.get("element", ""),
                "weapon": entry.get("weapon", ""),
                "rarity": entry.get("rarity", 5),
                "bodyType": entry.get("bodyType", "girl"),
                "glbUrl": f"/models/{entry['glbFile']}",
                "manifestUrl": f"/textures/{entry['manifestFile']}",
                "physicsUrl": f"/physics/{entry['physicsFile']}" if (is_ready and physics_path.is_file()) else None,
                "portraitUrl": f"/api/portrait/{mid_op}.png",
                "defaultMotion": entry.get("defaultMotion", "common_330"),
                "bipHeight": round(SOURCE_BIP_HEIGHT, 4),
                "cached": is_ready,
                "source": source,
                "volume": {},
            }
            self._models_public.append(pub)
            self._models_public_by_id[mid_op] = pub
            if is_ready:
                self._register_loaded_operator(entry, source, glb_path, meta_path, physics_path)

    def ensure_model(self, model_id: str) -> dict:
        mid_op = (model_id or DEFAULT_MODEL_ID).strip()
        if mid_op not in self._catalog_by_id:
            raise KeyError(f"Unknown operator model: {mid_op}")
        if mid_op in self._models:
            return dict(self._models_public_by_id[mid_op])

        lock = self._ensure_locks.setdefault(mid_op, threading.Lock())
        with lock:
            if mid_op in self._models:
                return dict(self._models_public_by_id[mid_op])
            entry = self._catalog_by_id[mid_op]
            source, glb_path, meta_path, _manifest_path, physics_path = self._resolve_operator_files(entry)
            if not glb_path.is_file():
                if not VFS_PYTHON_EXE.is_file() or not VFS_PIPELINE_SCRIPT.is_file():
                    raise FileNotFoundError(f"VFS extractor unavailable for {mid_op}")
                res = subprocess.run(
                    [str(VFS_PYTHON_EXE), "-B", str(VFS_PIPELINE_SCRIPT), "extract", mid_op],
                    capture_output=True,
                    text=True,
                )
                if res.returncode != 0:
                    raise RuntimeError(res.stderr.strip() or res.stdout.strip() or f"VFS extraction failed for {mid_op}")
                source = "vfs_cached"
            info = self._register_loaded_operator(entry, source, glb_path, meta_path, physics_path)
            self._motions_responses.pop(mid_op, None)
            return info

    def ensure_portrait(self, char_id: str) -> Path | None:
        cid = (char_id or "").strip()
        if cid not in self._catalog_by_id:
            return None
        cached_png = PORTRAITS_CACHE_DIR / f"{cid}.png"
        if cached_png.is_file():
            return cached_png
        with self._portrait_lock:
            if cached_png.is_file():
                return cached_png
            if not VFS_PYTHON_EXE.is_file() or not VFS_PIPELINE_SCRIPT.is_file():
                return None
            res = subprocess.run(
                [str(VFS_PYTHON_EXE), "-B", str(VFS_PIPELINE_SCRIPT), "portrait", cid],
                capture_output=True,
                text=True,
            )
            if res.returncode == 0 and cached_png.is_file():
                return cached_png
            return None

    def _resolve_model_id(self, model_id: str | None) -> str:
        if model_id and model_id in self._models:
            return model_id
        return DEFAULT_MODEL_ID if DEFAULT_MODEL_ID in self._models else (next(iter(self._models), DEFAULT_MODEL_ID))

    def _load_full_catalog(self) -> None:
        if VFS_PIPELINE_SCRIPT.is_file() and VFS_PYTHON_EXE.is_file() and not FULL_CATALOG_CACHE_PATH.is_file():
            try:
                subprocess.run(
                    [str(VFS_PYTHON_EXE), "-B", str(VFS_PIPELINE_SCRIPT), "scan"],
                    check=True,
                    capture_output=True,
                    text=True,
                )
            except Exception as exc:
                sys.stderr.write(f"[VFS] full catalog scan skipped ({exc})\n")

        data: dict = {}
        if FULL_CATALOG_CACHE_PATH.is_file():
            try:
                data = json.loads(FULL_CATALOG_CACHE_PATH.read_text(encoding="utf-8"))
            except Exception as exc:
                sys.stderr.write(f"[VFS] failed reading {FULL_CATALOG_CACHE_PATH}: {exc}\n")

        models_raw: dict[str, dict] = data.get("models", {}) if isinstance(data, dict) else {}
        shown_raw: dict[str, list[str]] = data.get("shown", {}) if isinstance(data, dict) else {}
        categories = data.get("categories", []) if isinstance(data, dict) else []
        if not models_raw:
            models_raw = {
                m["id"]: {
                    **m,
                    "kind": "operator",
                    "playable3d": True,
                    "warfarinRoute": {"kind": "operator", "primarySource": "local_vfs"},
                    "children": {
                        "variants": {"unmasked": False, "potential": []},
                        "animations": {"totalCount": 0, "counts": {}, "featured": {}, "all": []},
                        "expressions": {"supported": True, "featuredCount": 14, "totalCount": 103},
                        "weapons": [],
                        "props": [],
                        "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
                    },
                }
                for m in self._models_public
            }
            shown_raw = {"operator": [m["id"] for m in self._models_public]}
            categories = [{"id": "operator", "labelZh": "干员", "labelEn": "Operator", "count": len(self._models_public)}]

        self._full_catalog = {
            "format": data.get("format", "warfarin-v8-vfs"),
            "manifestVersion": data.get("manifestVersion", ""),
            "categories": categories,
            "counts": data.get("counts", {k: len(v) for k, v in shown_raw.items()}),
            "totalCount": int(data.get("totalCount") or len(models_raw)),
            "shown": shown_raw,
        }
        self._full_models_by_id = models_raw

        summaries: dict[str, dict] = {}
        for mid, node in models_raw.items():
            op_pub = self._models_public_by_id.get(mid)
            ch = node.get("children", {})
            anims = ch.get("animations", {})
            vars_d = ch.get("variants", {})
            cams = ch.get("camerasAndLights", {})
            summaries[mid] = {
                "id": mid,
                "kind": node.get("kind", "operator"),
                "nameZh": (op_pub.get("nameZh") if op_pub else None) or node.get("nameZh") or mid,
                "nameEn": (op_pub.get("nameEn") if op_pub else None) or node.get("nameEn") or mid,
                "tagZh": node.get("tagZh") or (op_pub.get("tagZh") if op_pub else ""),
                "tagEn": node.get("tagEn") or (op_pub.get("tagEn") if op_pub else ""),
                "element": node.get("element", ""),
                "weapon": node.get("weapon", ""),
                "rarity": node.get("rarity", 0),
                "bodyType": (op_pub.get("bodyType") if op_pub else None) or node.get("bodyType", ""),
                "playable3d": bool(op_pub or node.get("playable3d")),
                "ready": bool(op_pub and op_pub.get("ready")),
                "source": op_pub.get("source") if op_pub else ("vfs_index" if node.get("prefabBundleId", -1) != -1 else "tablecfg"),
                "portraitUrl": op_pub.get("portraitUrl") if op_pub else "",
                "defaultMotion": op_pub.get("defaultMotion") if op_pub else "",
                "childCounts": {
                    "animations": int(anims.get("totalCount") or 0),
                    "animBuckets": anims.get("counts", {}),
                    "weapons": len(ch.get("weapons", [])),
                    "props": len(ch.get("props", [])),
                    "potential": len(vars_d.get("potential", [])),
                    "unmasked": bool(vars_d.get("unmasked")),
                    "hasTrack": bool(cams.get("hasTrack")),
                    "expressions": int(ch.get("expressions", {}).get("featuredCount") or 0),
                },
            }
        self._full_summaries = summaries

    def reload_full_catalog(self) -> None:
        self._index_all_operators()
        self._load_full_catalog()

    def list_catalog(self, kind: str | None = None, query: str | None = None) -> dict:
        cat_filter = (kind or "").strip().lower()
        q = (query or "").strip().lower()
        shown = self._full_catalog.get("shown", {})
        if cat_filter and cat_filter != "all":
            ordered_ids = list(shown.get(cat_filter, []))
        else:
            ordered_ids = []
            for c in self._full_catalog.get("categories", []):
                ordered_ids.extend(shown.get(c["id"], []))

        items: list[dict] = []
        for mid in ordered_ids:
            s = self._full_summaries.get(mid)
            if not s:
                continue
            if mid in self._models_public_by_id:
                pub = self._models_public_by_id[mid]
                s["ready"] = bool(pub.get("ready"))
                s["source"] = pub.get("source", s["source"])
                s["portraitUrl"] = pub.get("portraitUrl", s["portraitUrl"])
            if q:
                hay = f"{s['id']} {s['nameZh']} {s['nameEn']} {s['tagZh']} {s['tagEn']}".lower()
                if q not in hay:
                    continue
            items.append(s)

        return {
            "format": self._full_catalog.get("format", "warfarin-v8-vfs"),
            "manifestVersion": self._full_catalog.get("manifestVersion", ""),
            "defaultId": DEFAULT_MODEL_ID if DEFAULT_MODEL_ID in self._models else (self._models_public[0]["id"] if self._models_public else DEFAULT_MODEL_ID),
            "categories": self._full_catalog.get("categories", []),
            "counts": self._full_catalog.get("counts", {}),
            "totalCount": self._full_catalog.get("totalCount", len(self._full_summaries)),
            "filteredCount": len(items),
            "items": items,
        }

    def get_catalog_item(self, item_id: str) -> dict:
        node = self._full_models_by_id.get(item_id)
        if not node:
            raise KeyError(f"Catalog item not found: {item_id}")
        pub = self._models_public_by_id.get(item_id)
        summary = self._full_summaries.get(item_id, {})
        return {
            **node,
            "playable3d": bool(pub or node.get("playable3d")),
            "ready": bool(pub and pub.get("ready")),
            "source": pub.get("source") if pub else summary.get("source", "vfs_index"),
            "portraitUrl": pub.get("portraitUrl") if pub else "",
        }

    def list_models(self) -> dict:
        return {
            "defaultId": DEFAULT_MODEL_ID if DEFAULT_MODEL_ID in self._models else (self._models_public[0]["id"] if self._models_public else DEFAULT_MODEL_ID),
            "models": self._models_public,
            "counts": self._full_catalog.get("counts", {"operator": len(self._models_public)}),
            "categories": self._full_catalog.get("categories", []),
            "totalCount": self._full_catalog.get("totalCount", len(self._models_public)),
        }

    def _build_motions_response(self, model_id: str = DEFAULT_MODEL_ID) -> dict:
        mid = self._resolve_model_id(model_id)
        is_jsspsi = (mid == DEFAULT_MODEL_ID)
        op_pack = self._combat_motion_packs.get(mid)

        # NEVER expose Jsspsi-exclusive si_* clips to non-Jsspsi operators
        base_items = [
            item for item in self._catalog_items
            if is_jsspsi or item.get("source") != "jsspsi"
        ]
        all_items_by_id: dict[str, dict] = {item["id"]: item for item in base_items}
        if op_pack:
            all_items_by_id.update(op_pack["items"])

        m_cfg = self._models.get(mid, {})
        pref_def = OPERATOR_DEFAULT_MOTIONS.get(mid) or m_cfg.get("defaultMotion") or (
            DEFAULT_MOTION_ID if is_jsspsi else "3c_idle"
        )
        if pref_def not in all_items_by_id:
            if op_pack:
                menu_op = next((it["id"] for it in op_pack["items_list"] if it.get("category") == "featured_menu"), None)
                pref_def = menu_op or op_pack["items_list"][0]["id"] if op_pack["items_list"] else pref_def
        if pref_def not in all_items_by_id:
            for fallback_id in (("si_158", "3c_idle", "common_330") if is_jsspsi else ("3c_idle", "common_330")):
                if fallback_id in all_items_by_id:
                    pref_def = fallback_id
                    break
        if pref_def not in all_items_by_id and base_items:
            pref_def = base_items[0]["id"]
        default_id = pref_def

        # Build per-operator featured IDs without leaking si_* to other operators
        featured_ids: list[str] = []
        seen_feat: set[str] = set()

        def _push_feat(fid: str) -> None:
            if fid in all_items_by_id and fid not in seen_feat:
                seen_feat.add(fid)
                featured_ids.append(fid)

        _push_feat(default_id)
        if op_pack:
            for item in op_pack["items_list"]:
                if item.get("category") == "featured_menu":
                    _push_feat(item["id"])
            for item in op_pack["items_list"]:
                if item.get("category") != "dialog":
                    _push_feat(item["id"])
        for fid in (FEATURED_IDS if is_jsspsi else COMMON_FEATURED_IDS):
            _push_feat(fid)
        featured_set = set(featured_ids)

        grouped: dict[str, list[dict]] = {cid: [] for cid, _, _ in CATEGORY_SPECS}
        seen_grouped: set[str] = set()
        items_clone_by_id: dict[str, dict] = {}

        def _add_grouped(item: dict) -> None:
            iid = item["id"]
            if iid in seen_grouped:
                return
            seen_grouped.add(iid)
            raw_cat = item.get("category") or "combat"
            if raw_cat == "battle":
                raw_cat = "combat"
            cat_id = raw_cat if raw_cat in grouped else "combat"
            cloned = {
                **item,
                "category": cat_id,
                "featured": iid in featured_set,
                "playable": True,
            }
            grouped[cat_id].append(cloned)
            items_clone_by_id[iid] = cloned

        if op_pack:
            for item in op_pack["items_list"]:
                _add_grouped(item)
        for item in base_items:
            _add_grouped(item)

        # Sort operator-exclusive clips first, then 3c_, then common_, then si_ clips
        for cid in grouped:
            grouped[cid].sort(
                key=lambda x: (
                    0 if (op_pack and x["id"] in op_pack["items"]) else (
                        1 if x["id"].startswith("3c_") else (2 if x["id"].startswith("common_") else 3)
                    ),
                    x["id"],
                )
            )

        featured = [items_clone_by_id[fid] for fid in featured_ids if fid in items_clone_by_id]
        categories = [
            {
                "id": cid,
                "labelZh": label_zh,
                "labelEn": label_en,
                "items": grouped[cid],
            }
            for cid, label_zh, label_en in CATEGORY_SPECS
        ]
        vfs_node = self._full_models_by_id.get(mid, {})
        raw_vfs_anims = vfs_node.get("children", {}).get("animations", {})
        vfs_anims = {
            **raw_vfs_anims,
            "categories": [
                {
                    "id": c["id"],
                    "labelZh": c["labelZh"],
                    "labelEn": c["labelEn"],
                    "count": len(c["items"]),
                }
                for c in categories
            ],
        }
        return {
            "modelId": mid,
            "defaultId": default_id,
            "total": len(items_clone_by_id),
            "featured": featured,
            "categories": categories,
            "vfsAnimations": vfs_anims,
        }

    def list_motions(self, model_id: str | None = None) -> dict:
        mid = self._resolve_model_id(model_id)
        resp = self._motions_responses.get(mid)
        if resp is None:
            resp = self._build_motions_response(mid)
            self._motions_responses[mid] = resp
        return resp

    def has_motion(self, motion_id: str) -> bool:
        return motion_id in self._rows

    def _get_clip_lock(self, motion_id: str) -> threading.Lock:
        with self._clip_locks_guard:
            lock = self._clip_locks.get(motion_id)
            if lock is None:
                lock = threading.Lock()
                self._clip_locks[motion_id] = lock
            return lock

    def _load_source_local(self, row: dict, skeleton_count: int | None = None) -> tuple[np.ndarray, dict[str, np.ndarray]]:
        data_path = Path(row["absDataPath"]) if row.get("absDataPath") else (MOTIONS_DIR / row["data"])
        count = int(skeleton_count or self._skeleton_count)
        with np.load(data_path, allow_pickle=False) as data:
            times = np.asarray(data["times"], dtype=np.float64).copy()
            frames = len(times)
            local: dict[str, np.ndarray] = {}
            for key in ("local_positions", "local_rotations", "local_scales"):
                base = data[key + "_base"]
                values = np.broadcast_to(base, (frames, count, base.shape[-1])).copy()
                idx_arr = data[key + "_indices"]
                if len(idx_arr) > 0:
                    values[:, idx_arr] = data[key + "_values"]
                local[key] = values
        times -= times[0]
        return times, local

    def _retarget_body(self, times: np.ndarray, local: dict[str, np.ndarray]) -> dict:
        frames = len(times)
        count = self._skeleton_count
        rotations = local["local_rotations"]
        positions = local["local_positions"]
        scales = local["local_scales"]
        parents = self._source_parents

        world_r = np.zeros((frames, count, 3, 3), dtype=np.float64)
        world_p = np.zeros((frames, count, 3), dtype=np.float64)
        world_s = np.zeros((frames, count, 3), dtype=np.float64)
        local_r = Rotation.from_quat(rotations.reshape(-1, 4)).as_matrix().reshape(frames, count, 3, 3)

        for idx in self._source_fk_order:
            p = parents[idx]
            if p >= 0:
                world_r[:, idx] = world_r[:, p] @ local_r[:, idx]
                world_p[:, idx] = world_p[:, p] + np.einsum(
                    "fij,fj->fi", world_r[:, p], positions[:, idx] * world_s[:, p]
                )
                world_s[:, idx] = world_s[:, p] * scales[:, idx]
            else:
                world_r[:, idx] = local_r[:, idx]
                world_p[:, idx] = positions[:, idx]
                world_s[:, idx] = scales[:, idx]

        conv = self._conversion
        source_r = conv @ world_r @ conv.T
        short = self._source_short
        mapping = self._mapping
        name_index = self._name_index
        source_rest = self._source_rest_rot
        calibration = self._calibration
        source_positions = self._source_rest_positions
        core = self._core

        target_r: dict[str, np.ndarray] = {}
        target_p: dict[str, np.ndarray] = {}
        n_mapped = len(self._mapped_names)
        quaternions = np.zeros((frames, n_mapped + 2, 4), dtype=np.float64)
        quaternions[:, :, 0] = 1.0
        locations = np.zeros((frames, n_mapped + 2, 3), dtype=np.float64)

        for name, parent, relative in self._target_order:
            if parent:
                basis_r = target_r[parent] @ relative[:3, :3]
                basis_p = target_p[parent] + np.einsum("fij,j->fi", target_r[parent], relative[:3, 3])
            else:
                basis_r = np.broadcast_to(relative[:3, :3], (frames, 3, 3))
                basis_p = np.broadcast_to(relative[:3, 3], (frames, 3)).copy()
            if name in mapping:
                src_name = mapping[name]
                src_idx = short[src_name]
                wanted = source_r[:, src_idx] @ source_rest[src_name].T @ calibration[name]
                delta = np.zeros((frames, 3), dtype=np.float64)
                if name not in core:
                    delta = (positions[:, src_idx] - source_positions[src_idx]) @ conv.T
                    if parents[src_idx] >= 0:
                        delta = np.einsum("fij,fj->fi", source_r[:, parents[src_idx]], delta)
                quaternions[:, name_index[name]] = Rotation.from_matrix(
                    np.swapaxes(basis_r, 1, 2) @ wanted
                ).as_quat()[:, [3, 0, 1, 2]]
                locations[:, name_index[name]] = np.einsum("fji,fj->fi", basis_r, delta)
                target_r[name] = wanted
                target_p[name] = basis_p + delta
            else:
                target_r[name] = basis_r
                target_p[name] = basis_p

        desired = (
            ((world_p[:, short["Bip001_L_Thigh"]] + world_p[:, short["Bip001_R_Thigh"]]) * 0.5)
            @ conv.T
            * self._scale_ratio
            + self._target_hip
            - self._source_hip * self._scale_ratio
        )
        locations[:, n_mapped] = (
            desired - (target_p["左足D"] + target_p["右足D"]) * 0.5
        ) @ self._center_rest_inv_T
        _hemisphere_continuity(quaternions)

        all_names = self._mapped_names + ["センター", "全ての親"]
        if not (np.isfinite(quaternions).all() and np.isfinite(locations).all() and np.isfinite(times).all()):
            raise UnsupportedMotion("Non-finite retargeted body motion")
        if np.max(np.abs(np.linalg.norm(quaternions, axis=-1) - 1.0)) > 1e-3:
            raise UnsupportedMotion("Retargeted quaternion is not unit length")
        return {
            "names": all_names,
            "quaternions": quaternions,  # wxyz
            "locations": locations,
            "times": times,
        }

    def _retarget_hair(self, local: dict[str, np.ndarray]) -> dict:
        """Exact subdivided E-hair retargeting (from hair_retarget.py)."""
        short = self._source_short
        parents = self._source_parents
        source_head = short["Bip001_Head"]
        source_chains = {
            side: [short[f"{side}_hairE_{i:02}_jnt"] for i in range(1, 11)] for side in ("L", "R")
        }
        target_head = self._target_name_to_idx["頭"]
        target_chains = {
            side: [self._target_name_to_idx[f"{side}_hairE_jnt{i}"] for i in range(1, 18)]
            for side in ("L", "R")
        }

        needed: set[int] = set()
        order: list[int] = []

        def src_visit(i: int) -> None:
            if i in needed:
                return
            if parents[i] >= 0:
                src_visit(parents[i])
            needed.add(i)
            order.append(i)

        for side in ("L", "R"):
            for j, idx in enumerate(source_chains[side]):
                expected = source_head if j == 0 else source_chains[side][j - 1]
                if parents[idx] != expected:
                    raise UnsupportedHairMotion("Source hair chain mismatch")
                src_visit(idx)
            for j, idx in enumerate(target_chains[side]):
                expected = target_head if j == 0 else target_chains[side][j - 1]
                if self._target_parents.get(idx) != expected:
                    raise UnsupportedHairMotion("Target hair chain mismatch")

        positions = np.asarray(local["local_positions"], dtype=np.float64)
        rotations = np.asarray(local["local_rotations"], dtype=np.float64)
        scales = np.asarray(local["local_scales"], dtype=np.float64)
        subset = list(needed)
        if not all(np.isfinite(a[:, subset]).all() for a in (positions, rotations, scales)):
            raise UnsupportedHairMotion("Non-finite hair source")
        if np.max(np.abs(scales[:, subset] - 1.0)) > 2e-5:
            raise UnsupportedHairMotion("Unsupported hair/head scale")
        if np.min(np.linalg.norm(rotations[:, subset], axis=-1)) < 1e-6:
            raise UnsupportedHairMotion("Invalid hair source quaternion")

        child_ids = [i for chain in source_chains.values() for i in chain[1:]]
        if float(np.max(np.abs(positions[:, child_ids] - self._source_rest_positions[child_ids]))) > HAIR_ANIMATED_TRANSLATION_TOLERANCE:
            raise UnsupportedHairMotion("Animated non-root hair translations")

        rest_r: dict[int, np.ndarray] = {}
        rest_p: dict[int, np.ndarray] = {}
        anim_r: dict[int, np.ndarray] = {}
        anim_p: dict[int, np.ndarray] = {}
        for i in order:
            p = parents[i]
            r0 = Rotation.from_quat(self._source_rest_rotations[i]).as_matrix()
            rt = Rotation.from_quat(rotations[:, i]).as_matrix()
            if p >= 0:
                rest_r[i] = rest_r[p] @ r0
                rest_p[i] = rest_p[p] + rest_r[p] @ self._source_rest_positions[i]
                anim_r[i] = anim_r[p] @ rt
                anim_p[i] = anim_p[p] + np.einsum("fij,fj->fi", anim_r[p], positions[:, i])
            else:
                rest_r[i], rest_p[i] = r0, self._source_rest_positions[i]
                anim_r[i], anim_p[i] = rt, positions[:, i]

        head_target = self._target_world(target_head)
        th_r, th_p = head_target[:3, :3], head_target[:3, 3]
        sh_r, sh_p = rest_r[source_head], rest_p[source_head]
        conversion = th_r.T @ HAIR_MIRROR @ sh_r
        src_head_inv = anim_r[source_head].transpose(0, 2, 1)

        outputs = []
        root_positions = []
        for side in ("L", "R"):
            s_chain, t_chain = source_chains[side], target_chains[side]
            src_rest_pts = np.array([sh_r.T @ (rest_p[i] - sh_p) for i in s_chain])
            expected_pts = src_rest_pts @ conversion.T
            tgt_rest_pts = np.array([th_r.T @ (self._target_world(i)[:3, 3] - th_p) for i in t_chain])
            odd_err = float(np.linalg.norm(tgt_rest_pts[::2] - expected_pts[:9], axis=1).max())
            mid_err = float(np.linalg.norm(tgt_rest_pts[1::2] - (expected_pts[:8] + expected_pts[1:9]) * 0.5, axis=1).max())
            if max(odd_err, mid_err) > HAIR_POSITION_TOLERANCE:
                raise UnsupportedHairMotion("Rest hair curve mismatch")

            desired_rel = []
            for j, t_idx in enumerate(t_chain):
                s_idx = s_chain[j // 2]
                tgt_rest_rot = self._target_world(t_idx)[:3, :3]
                src_rel_rest = sh_r.T @ rest_r[s_idx]
                src_rel_cur = src_head_inv @ anim_r[s_idx]
                delta = conversion @ src_rel_cur @ src_rel_rest.T @ conversion.T
                tgt_rel_rest = th_r.T @ tgt_rest_rot
                desired = delta @ tgt_rel_rest
                desired_rel.append(desired)
                parent_inv = np.eye(3) if j == 0 else desired_rel[j - 1].transpose(0, 2, 1)
                q = Rotation.from_matrix(parent_inv @ desired).as_quat()
                if len(q) > 1:
                    signs = np.cumprod(np.where(np.sum(q[1:] * q[:-1], axis=1) < 0.0, -1.0, 1.0))
                    q[1:] *= signs[:, None]
                outputs.append(q)

            src_root_cur = np.einsum("fij,fj->fi", src_head_inv, anim_p[s_chain[0]] - anim_p[source_head])
            tgt_root_rest = np.asarray(self._gltf["nodes"][t_chain[0]].get("translation", [0.0, 0.0, 0.0]))
            root_positions.append(tgt_root_rest + (src_root_cur - src_rest_pts[0]) @ conversion.T)

        quaternions = np.stack(outputs, axis=1)  # (F, 34, 4) xyzw
        result_positions = np.stack(root_positions, axis=1)  # (F, 2, 3)
        if not (np.isfinite(quaternions).all() and np.isfinite(result_positions).all()):
            raise UnsupportedHairMotion("Non-finite hair output")
        return {
            "names": HAIR_TARGET_NAMES,
            "quaternions": quaternions,
            "position_names": HAIR_ROOT_NAMES,
            "positions": result_positions,
        }

    def _pack_clip(self, motion_id: str, row: dict, body: dict, hair: dict | None) -> tuple[dict, bytes]:
        item = self._items_by_id[motion_id]
        times = np.ascontiguousarray(body["times"], dtype="<f4")
        frames = int(len(times))
        duration = float(body["times"][-1])
        fps = (frames - 1) / duration if duration > 0 else float(row.get("fps", 60.0))

        blocks: list[bytes] = []
        tracks: list[dict] = []
        byte_offset = 0

        # Block 0: times (Float32Array of length frames)
        times_bytes = times.tobytes()
        blocks.append(times_bytes)
        times_meta = {"offset": byte_offset, "length": frames}
        byte_offset += len(times_bytes)

        def append_track(node_name: str, prop: str, arr: np.ndarray) -> None:
            nonlocal byte_offset
            flat = np.ascontiguousarray(arr, dtype="<f4").reshape(-1)
            if not np.isfinite(flat).all():
                raise UnsupportedMotion(f"Non-finite value in track {node_name}.{prop}")
            raw = flat.tobytes()
            tracks.append({
                "node": node_name,
                "prop": prop,
                "offset": byte_offset,
                "length": int(flat.size),
            })
            blocks.append(raw)
            byte_offset += len(raw)

        # Body tracks -> glTF target-local bind space (exact _make_tracks math)
        always_pos_nodes = {"センター", "全ての親"}
        for idx, name in enumerate(body["names"]):
            node = self._target_nodes.get(name)
            if node is None:
                raise UnsupportedMotion(f"Calibrated bone missing from target GLB: {name}")
            rest_q_arr = np.asarray(node.get("rotation", [0.0, 0.0, 0.0, 1.0]), dtype=np.float64)
            rest_q = Rotation.from_quat(rest_q_arr)
            rest_t = np.asarray(node.get("translation", [0.0, 0.0, 0.0]), dtype=np.float64)

            basis = Rotation.from_quat(body["quaternions"][:, idx, [1, 2, 3, 0]])
            rotation = (rest_q * basis).as_quat()
            _hemisphere_continuity(rotation)
            position = rest_t + rest_q.apply(body["locations"][:, idx])

            if name in always_pos_nodes or float(np.max(np.abs(position - rest_t))) > 1e-6:
                append_track(name, "position", position)
            append_track(name, "quaternion", rotation)

        # Hair E-chain tracks (native retargeted if supported, else rest pose so clip switches reset hair)
        hair_retargeted = hair is not None
        if hair is not None:
            for idx, name in enumerate(hair["position_names"]):
                append_track(name, "position", hair["positions"][:, idx])
            for idx, name in enumerate(hair["names"]):
                append_track(name, "quaternion", hair["quaternions"][:, idx])
        else:
            for name in HAIR_ROOT_NAMES:
                node = self._target_nodes.get(name)
                if node is not None:
                    rest_t = np.asarray(node.get("translation", [0.0, 0.0, 0.0]), dtype=np.float64)
                    append_track(name, "position", np.broadcast_to(rest_t, (frames, 3)))
            for name in HAIR_TARGET_NAMES:
                node = self._target_nodes.get(name)
                if node is not None:
                    rest_q = np.asarray(node.get("rotation", [0.0, 0.0, 0.0, 1.0]), dtype=np.float64)
                    append_track(name, "quaternion", np.broadcast_to(rest_q, (frames, 4)))

        src_path = Path(row["absDataPath"]) if row.get("absDataPath") else (MOTIONS_DIR / row["data"])
        src_mtime = int(src_path.stat().st_mtime) if src_path.is_file() else 0
        binary = b"".join(blocks)
        metadata = {
            "id": motion_id,
            "name": row["name"],
            "title": item["title"],
            "duration": round(duration, 6),
            "frames": frames,
            "fps": round(fps, 4),
            "loop": item["loop"],
            "hairRetargeted": hair_retargeted,
            "cacheVersion": CACHE_VERSION,
            "sourceMtime": src_mtime,
            "binaryUrl": f"/api/motion-bin/{motion_id}?v={CACHE_VERSION}-{src_mtime}",
            "binaryBytes": len(binary),
            "times": times_meta,
            "tracks": tracks,
        }
        return metadata, binary

    def _pack_native_clip(
        self,
        motion_id: str,
        row: dict,
        times: np.ndarray,
        local: dict[str, np.ndarray],
        model_id: str = DEFAULT_MODEL_ID,
        op_pack: dict | None = None,
    ) -> tuple[dict, bytes]:
        item = op_pack["items"][motion_id] if op_pack else self._items_by_id[motion_id]
        times_f32 = np.ascontiguousarray(times, dtype="<f4")
        frames = int(len(times_f32))
        duration = float(times[-1])
        fps = (frames - 1) / duration if duration > 0 else float(row.get("fps", 60.0))

        blocks: list[bytes] = []
        tracks: list[dict] = []
        byte_offset = 0

        times_bytes = times_f32.tobytes()
        blocks.append(times_bytes)
        times_meta = {"offset": byte_offset, "length": frames}
        byte_offset += len(times_bytes)

        def append_track(node_name: str, prop: str, arr: np.ndarray) -> None:
            nonlocal byte_offset
            flat = np.ascontiguousarray(arr, dtype="<f4").reshape(-1)
            if not np.isfinite(flat).all():
                return
            raw = flat.tobytes()
            tracks.append({
                "node": node_name,
                "prop": prop,
                "offset": byte_offset,
                "length": int(flat.size),
            })
            blocks.append(raw)
            byte_offset += len(raw)

        pos_all = local["local_positions"]
        rot_all = local["local_rotations"]
        scl_all = local["local_scales"]
        rest_p_all = op_pack["rest_p"] if op_pack else self._source_rest_positions
        rest_r_all = op_pack["rest_r"] if op_pack else self._source_rest_rotations

        is_default_model = model_id == DEFAULT_MODEL_ID or model_id not in self._models
        if op_pack is not None:
            m_info = self._models.get(model_id, {})
            nodes_map = m_info.get("nodes_by_name") or {}
            bone_indices = []
            for idx, path in enumerate(op_pack["skeleton"]["paths"]):
                short_name = path.rsplit("/", 1)[-1]
                if short_name and (not nodes_map or short_name in nodes_map):
                    bone_indices.append((idx, short_name))
            tgt_rest_map = m_info.get("rest_translations") or {}
            hip_scale = 1.0
        elif is_default_model:
            bone_indices = self._native_bone_indices
            tgt_rest_map = {}
            hip_scale = 1.0
        else:
            m_info = self._models[model_id]
            bone_indices = m_info["native_indices"]
            tgt_rest_map = m_info["rest_translations"]
            hip_scale = float(m_info.get("bipHeight") or SOURCE_BIP_HEIGHT) / SOURCE_BIP_HEIGHT

        root_pos_bones = {"Root", "Bip001", "Bip001_Pelvis"}

        for idx, name in bone_indices:
            p_src = pos_all[:, idx, :]
            q_src = rot_all[:, idx, :]
            s_src = scl_all[:, idx, :]

            # Skip completely static non-core bones (keeps facial bones & neutral anchors untouched unless animated)
            p_delta = float(np.max(np.abs(p_src - rest_p_all[idx])))
            q_dot = np.abs(np.sum(q_src * rest_r_all[idx], axis=-1))
            q_delta = float(np.max(1.0 - np.clip(q_dot, 0.0, 1.0)))
            s_delta = float(np.max(np.abs(s_src - 1.0)))

            is_core = name in self._native_always_bones
            if not is_core and p_delta < 1e-5 and q_delta < 1e-6 and s_delta < 1e-5:
                continue

            # Exact Unity LH -> glTF RH conversion: pos (-x, y, z), quat (qx, -qy, -qz, qw)
            if is_default_model:
                if is_core or p_delta >= 1e-5:
                    pos_gltf = np.column_stack((-p_src[:, 0], p_src[:, 1], p_src[:, 2]))
                    append_track(name, "position", pos_gltf)
            else:
                # For non-girl rigs (endminm, laevat, etc.), preserve target child bone lengths & scale hip delta
                if name in root_pos_bones or (not is_core and p_delta >= 1e-5):
                    src_rest_u = rest_p_all[idx]
                    src_rest_g = np.array([-src_rest_u[0], src_rest_u[1], src_rest_u[2]], dtype=np.float64)
                    tgt_rest_g = tgt_rest_map.get(name, src_rest_g)
                    scale_f = hip_scale if name in root_pos_bones else 1.0
                    pos_src_g = np.column_stack((-p_src[:, 0], p_src[:, 1], p_src[:, 2]))
                    pos_gltf = tgt_rest_g + (pos_src_g - src_rest_g) * scale_f
                    append_track(name, "position", pos_gltf)

            quat_gltf = np.column_stack((q_src[:, 0], -q_src[:, 1], -q_src[:, 2], q_src[:, 3])).copy()
            if not is_default_model and self._models.get(model_id, {}).get("bodyType") == "lady" and name in ("Bip001_L_UpperArm", "Bip001_R_UpperArm"):
                row_l = row["name"].lower()
                is_idle_pose = (
                    any(tok in row_l for tok in ("_ui_", "idle", "stand", "overview", "show", "attract", "dialog"))
                    or motion_id in ("common_330", "si_158", "si_159", "si_068", "si_059", "si_124", "si_125", "si_123")
                )
                if is_idle_pose:
                    # Offset narrow girl-rig shoulder adduction outward for standing/UI poses on tall/flared-skirt lady rigs
                    delta_deg = -8.5 if name == "Bip001_L_UpperArm" else 8.5
                    q_delta = Rotation.from_euler("y", delta_deg, degrees=True)
                    quat_gltf = (Rotation.from_quat(quat_gltf) * q_delta).as_quat()
            norms = np.linalg.norm(quat_gltf, axis=-1, keepdims=True)
            quat_gltf = quat_gltf / np.maximum(norms, 1e-8)
            _hemisphere_continuity(quat_gltf)
            append_track(name, "quaternion", quat_gltf)

            if s_delta >= 1e-4:
                append_track(name, "scale", s_src)

        src_path = Path(row["absDataPath"]) if row.get("absDataPath") else (MOTIONS_DIR / row["data"])
        src_mtime = int(src_path.stat().st_mtime) if src_path.is_file() else 0
        binary = b"".join(blocks)
        bin_url = (
            f"/api/motion-bin/{motion_id}?v={CACHE_VERSION}-{src_mtime}"
            if is_default_model
            else f"/api/motion-bin/{motion_id}?model={model_id}&v={CACHE_VERSION}-{src_mtime}"
        )
        metadata = {
            "id": motion_id,
            "modelId": model_id,
            "name": row["name"],
            "title": item["title"],
            "duration": round(duration, 6),
            "frames": frames,
            "fps": round(fps, 4),
            "loop": item["loop"],
            "nativeDirect": True,
            "cacheVersion": CACHE_VERSION,
            "sourceMtime": src_mtime,
            "binaryUrl": bin_url,
            "binaryBytes": len(binary),
            "times": times_meta,
            "tracks": tracks,
        }
        return metadata, binary

    def _active_cache_dir(self, model_id: str = DEFAULT_MODEL_ID) -> Path:
        if not self._native_mode:
            return CACHE_DIR
        mid = self._resolve_model_id(model_id)
        return NATIVE_CACHE_DIR if mid == DEFAULT_MODEL_ID else (NATIVE_CACHE_DIR / mid)

    def get_motion(self, motion_id: str, model_id: str | None = None) -> dict:
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", motion_id):
            raise ValueError("Invalid motion identifier")
        mid = self._resolve_model_id(model_id)
        op_pack = self._combat_motion_packs.get(mid)
        if op_pack and motion_id in op_pack["rows"]:
            row = op_pack["rows"][motion_id]
            use_op_pack = op_pack
        else:
            row = self._rows.get(motion_id)
            use_op_pack = None
        if row is None:
            raise KeyError(f"Motion not found: {motion_id}")

        src_path = Path(row["absDataPath"]) if row.get("absDataPath") else (MOTIONS_DIR / row["data"])
        src_mtime = int(src_path.stat().st_mtime) if src_path.is_file() else 0
        cdir = self._active_cache_dir(mid)
        json_path = cdir / f"{motion_id}.json"
        bin_path = cdir / f"{motion_id}.bin"

        # Fast path: valid cache already on disk
        if json_path.is_file() and bin_path.is_file():
            try:
                cached = json.loads(json_path.read_text(encoding="utf-8"))
                if (
                    cached.get("cacheVersion") == CACHE_VERSION
                    and cached.get("sourceMtime") == src_mtime
                    and cached.get("id") == motion_id
                    and cached.get("binaryBytes") == bin_path.stat().st_size
                ):
                    return cached
            except Exception:
                pass

        # Per-clip lock so concurrent requests for the same ID+model process only once
        with self._get_clip_lock(f"{mid}:{motion_id}"):
            if json_path.is_file() and bin_path.is_file():
                try:
                    cached = json.loads(json_path.read_text(encoding="utf-8"))
                    if (
                        cached.get("cacheVersion") == CACHE_VERSION
                        and cached.get("sourceMtime") == src_mtime
                        and cached.get("id") == motion_id
                        and cached.get("binaryBytes") == bin_path.stat().st_size
                    ):
                        return cached
                except Exception:
                    pass

            times, local = self._load_source_local(row, skeleton_count=(use_op_pack["count"] if use_op_pack else None))
            if self._native_mode:
                metadata, binary = self._pack_native_clip(motion_id, row, times, local, model_id=mid, op_pack=use_op_pack)
            else:
                body = self._retarget_body(times, local)
                hair = None
                try:
                    hair = self._retarget_hair(local)
                except (UnsupportedHairMotion, ValueError):
                    hair = None
                metadata, binary = self._pack_clip(motion_id, row, body, hair)

            cdir.mkdir(parents=True, exist_ok=True)
            bin_tmp = cdir / f"{motion_id}.bin.tmp"
            json_tmp = cdir / f"{motion_id}.json.tmp"
            bin_tmp.write_bytes(binary)
            bin_tmp.replace(bin_path)
            json_tmp.write_text(json.dumps(metadata, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            json_tmp.replace(json_path)
            return metadata

    def get_motion_bin_path(self, motion_id: str, model_id: str | None = None) -> Path:
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", motion_id):
            raise ValueError("Invalid motion identifier")
        mid = self._resolve_model_id(model_id)
        op_pack = self._combat_motion_packs.get(mid)
        if motion_id not in self._rows and not (op_pack and motion_id in op_pack["rows"]):
            raise KeyError(f"Motion not found: {motion_id}")
        self.get_motion(motion_id, model_id=mid)
        return self._active_cache_dir(mid) / f"{motion_id}.bin"


class NativeExpressionEngine:
    """Evaluates Endfield facial expressions directly from native-face-support configs onto glTF facial bones."""

    LABELS_ZH = {
        "normala": "平静", "normal01": "平静 01", "happym": "开心 (M)", "happys": "开心 (S)", "happyl": "开心 (L)",
        "happysquinta": "眯眼笑", "smile01": "微笑 01", "smile02": "微笑 02", "smile03": "微笑 03",
        "smilerelieved01": "释然微笑", "laugh01": "大笑", "laugha": "朗笑",
        "angryl": "生气 (L)", "angrym": "生气 (M)", "angrys": "生气 (S)", "anger01": "怒意",
        "angermild01": "微愠", "angerserious01": "严厉生气", "sad01": "悲伤 01", "sad02": "悲伤 02",
        "sadl": "悲伤 (L)", "sadm": "悲伤 (M)", "sads": "悲伤 (S)", "worrieda": "担忧",
        "komari01": "困扰 01", "komari02": "困扰 02", "puzzled01": "疑惑", "puzzlea": "困惑",
        "surprise01": "惊讶 01", "surprise02": "惊讶 02", "surprisedla": "大惊", "shya": "害羞",
        "tsundere01": "傲娇", "tsunderea": "傲娇 A", "deyi01": "得意", "badsmile01": "坏笑",
        "cool01": "冷峻", "seriousa": "严肃", "favoura": "好感", "confidencea": "自信",
        "contempta": "轻蔑", "despisea": "鄙夷", "disdaina": "不屑", "afraidl": "害怕",
        "pain01": "痛苦", "thinkcloseeyes01": "闭眼思考", "thinklooklefta": "侧目思考",
        "relaxa": "放松", "idlea": "待机自然", "threaten01": "威吓",
    }

    FEATURED_CODES = [
        "normala", "smile01", "happym", "happysquinta", "laugh01", "shya",
        "tsundere01", "deyi01", "badsmile01", "komari01", "worrieda",
        "surprise01", "angryl", "sad01", "cool01", "thinkcloseeyes01",
    ]

    def __init__(
        self,
        skeleton_data: dict,
        all_gltf_nodes: dict[str, dict],
        models_info: dict[str, dict] | None = None,
    ) -> None:
        self._skeleton = skeleton_data
        self._all_gltf_nodes = all_gltf_nodes
        self._models_info = models_info or {}
        self._paths = list(skeleton_data["paths"])
        self._short_names = [p.rsplit("/", 1)[-1] for p in self._paths]
        self._rest_p = np.asarray(skeleton_data["local_positions"], dtype=np.float64)
        self._rest_q = np.asarray(skeleton_data["local_rotations"], dtype=np.float64)
        self._items: list[dict] = []
        self._by_id: dict[str, dict] = {}
        self._controls: dict[str, dict] = {}
        self._base_pose: dict[int, dict] = {}
        self._lock = threading.Lock()

        mf_path = FACE_SUPPORT_DIR / "manifest.json"
        drv_path = FACE_SUPPORT_DIR / "avatar-driver.json"
        if not (mf_path.is_file() and drv_path.is_file()):
            return

        mf = json.loads(mf_path.read_text(encoding="utf-8"))
        drv = json.loads(drv_path.read_text(encoding="utf-8"))
        self._controls = {m["control"]: m["data"] for m in drv.get("mappings", [])}
        self._base_pose = {int(b["boneID"]): b for b in drv.get("base_pose", [])}

        for pid, pinfo in mf.get("poses", {}).items():
            cfg_path = SI_STUDIO_ROOT / pinfo["path"]
            if not cfg_path.is_file():
                continue
            stem = cfg_path.stem.lower()
            code = stem.replace("data_facialmorph_emotion_", "").replace("data_facialmorph_pose_", "")
            content_meta = mf.get("content", {}).get(pid, {})
            kind = content_meta.get("expression_content", "full_face_controls")
            if kind == "eye_highlight_only":
                continue
            label_zh = self.LABELS_ZH.get(code) or f"{content_meta.get('expression_content_label', '表情')} · {code}"
            label_en = code.replace("_", " ").title()
            item = {
                "id": code,
                "code": code,
                "poseId": pid,
                "labelZh": label_zh,
                "labelEn": label_en,
                "kind": kind,
                "featured": code in self.FEATURED_CODES,
                "path": str(cfg_path),
            }
            if code not in self._by_id:
                self._by_id[code] = item
                self._items.append(item)

        order_map = {c: i for i, c in enumerate(self.FEATURED_CODES)}
        self._items.sort(key=lambda x: (0 if x["featured"] else 1, order_map.get(x["code"], 999), x["code"]))

    def _resolve_expr_model(self, model_id: str | None) -> str:
        if model_id and model_id in self._models_info:
            return model_id
        return DEFAULT_MODEL_ID

    def _expr_cache_dir(self, model_id: str) -> Path:
        return EXPR_CACHE_DIR if model_id == DEFAULT_MODEL_ID else (EXPR_CACHE_DIR / model_id)

    def list_expressions(self, model_id: str | None = None) -> dict:
        mid = self._resolve_expr_model(model_id)
        return {
            "modelId": mid,
            "total": len(self._items),
            "featured": [x for x in self._items if x["featured"]],
            "items": self._items,
        }

    def get_expression(self, expr_id: str, model_id: str | None = None) -> dict:
        if expr_id not in self._by_id:
            raise KeyError(f"Expression not found: {expr_id}")
        mid = self._resolve_expr_model(model_id)
        item = self._by_id[expr_id]
        cdir = self._expr_cache_dir(mid)
        cdir.mkdir(parents=True, exist_ok=True)
        jpath = cdir / f"{expr_id}.json"
        bpath = cdir / f"{expr_id}.bin"
        if jpath.is_file() and bpath.is_file():
            try:
                cached = json.loads(jpath.read_text(encoding="utf-8"))
                if cached.get("cacheVersion") == CACHE_VERSION and cached.get("binaryBytes") == bpath.stat().st_size:
                    return cached
            except Exception:
                pass

        with self._lock:
            if jpath.is_file() and bpath.is_file():
                try:
                    cached = json.loads(jpath.read_text(encoding="utf-8"))
                    if cached.get("cacheVersion") == CACHE_VERSION and cached.get("binaryBytes") == bpath.stat().st_size:
                        return cached
                except Exception:
                    pass

            cfg = json.loads(Path(item["path"]).read_text(encoding="utf-8"))
            weights: dict[str, float] = {}
            if "_pose" in cfg:
                for rows in cfg["_pose"].values():
                    if isinstance(rows, list):
                        for row in rows:
                            if isinstance(row, dict) and "_ctrlName" in row:
                                weights[row["_ctrlName"]] = float(row.get("_value", 0.0))
            else:
                for rows in cfg.values():
                    if isinstance(rows, list):
                        for row in rows:
                            if isinstance(row, dict) and "_ctrlName" in row and "_curve" in row:
                                keys = row["_curve"].get("m_Curve", [])
                                if keys:
                                    weights[row["_ctrlName"]] = float(keys[0].get("value", 0.0))

            affected: dict[int, dict[str, np.ndarray]] = {}
            for cname, wval in weights.items():
                if abs(wval) <= 1e-6 or cname not in self._controls:
                    continue
                mapping = self._controls[cname]
                if mapping.get("partType") == 32:
                    continue
                for bone in mapping.get("bones", []):
                    bid = int(bone["boneID"])
                    if self._short_names[bid] == "jawJoint":
                        continue
                    slot = affected.setdefault(
                        bid,
                        {"position": np.zeros(3), "rotation": np.zeros(3), "scale": np.zeros(3)},
                    )
                    for field in ("position", "rotation", "scale"):
                        v = bone[field]
                        slot[field] += wval * np.array([v["x"], v["y"], v["z"]], dtype=np.float64)

            blocks: list[bytes] = []
            tracks: list[dict] = []
            byte_off = 0
            times_bytes = np.array([0.0], dtype="<f4").tobytes()
            blocks.append(times_bytes)
            times_meta = {"offset": 0, "length": 1}
            byte_off += len(times_bytes)

            def add_t(node_name: str, prop: str, vec: np.ndarray) -> None:
                nonlocal byte_off
                raw = np.asarray(vec, dtype="<f4").tobytes()
                tracks.append({"node": node_name, "prop": prop, "offset": byte_off, "length": int(vec.size)})
                blocks.append(raw)
                byte_off += len(raw)

            m_info = self._models_info.get(mid)
            target_nodes = m_info["nodes_by_name"] if m_info else self._all_gltf_nodes
            target_rest_map = m_info["rest_translations"] if m_info else {}
            is_default_model = mid == DEFAULT_MODEL_ID or not m_info

            for bid, delta in sorted(affected.items()):
                name = self._short_names[bid]
                if name not in target_nodes or bid not in self._base_pose:
                    continue
                bp = self._base_pose[bid]["rotation"]
                euler = np.array([bp["x"], bp["y"], bp["z"]], dtype=np.float64)
                ref_r = Rotation.from_euler("xyz", euler * [1, -1, -1], degrees=True)
                des_r = Rotation.from_euler("xyz", (euler + delta["rotation"]) * [1, -1, -1], degrees=True)

                # Rebase facial delta onto target model's actual rest quaternion (glTF RH -> Unity LH)
                if not is_default_model and "rotation" in target_nodes[name]:
                    tq_g = target_nodes[name]["rotation"]
                    tgt_rest_q = np.array([tq_g[0], -tq_g[1], -tq_g[2], tq_g[3]], dtype=np.float64)
                    tgt_norm = np.linalg.norm(tgt_rest_q)
                    if tgt_norm > 1e-8:
                        tgt_rest_q /= tgt_norm
                    else:
                        tgt_rest_q = self._rest_q[bid]
                else:
                    tgt_rest_q = self._rest_q[bid]

                q_unity = (Rotation.from_quat(tgt_rest_q) * ref_r.inv() * des_r).as_quat()

                if is_default_model:
                    p_unity = self._rest_p[bid] + delta["position"]
                    p_gltf = np.array([-p_unity[0], p_unity[1], p_unity[2]])
                else:
                    dp = delta["position"]
                    dp_gltf = np.array([-dp[0], dp[1], dp[2]], dtype=np.float64)
                    src_u = self._rest_p[bid]
                    tgt_rest = target_rest_map.get(name, np.array([-src_u[0], src_u[1], src_u[2]], dtype=np.float64))
                    p_gltf = tgt_rest + dp_gltf

                s_unity = np.maximum(1.0 + delta["scale"], 1e-4)

                # Unity -> glTF (-x, y, z) and (qx, -qy, -qz, qw)
                add_t(name, "position", p_gltf)
                q_gltf = np.array([q_unity[0], -q_unity[1], -q_unity[2], q_unity[3]])
                q_gltf /= max(np.linalg.norm(q_gltf), 1e-8)
                add_t(name, "quaternion", q_gltf)
                if np.max(np.abs(s_unity - 1.0)) > 1e-4:
                    add_t(name, "scale", s_unity)

            binary = b"".join(blocks)
            bin_url = (
                f"/api/expression-bin/{expr_id}?v={CACHE_VERSION}"
                if is_default_model
                else f"/api/expression-bin/{expr_id}?model={mid}&v={CACHE_VERSION}"
            )
            meta = {
                "id": expr_id,
                "modelId": mid,
                "code": item["code"],
                "labelZh": item["labelZh"],
                "labelEn": item["labelEn"],
                "duration": 0.0,
                "frames": 1,
                "cacheVersion": CACHE_VERSION,
                "binaryUrl": bin_url,
                "binaryBytes": len(binary),
                "times": times_meta,
                "tracks": tracks,
            }
            btmp = cdir / f"{expr_id}.bin.tmp"
            jtmp = cdir / f"{expr_id}.json.tmp"
            btmp.write_bytes(binary)
            btmp.replace(bpath)
            jtmp.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            jtmp.replace(jpath)
            return meta

    def get_expression_bin_path(self, expr_id: str, model_id: str | None = None) -> Path:
        if expr_id not in self._by_id:
            raise KeyError(f"Expression not found: {expr_id}")
        mid = self._resolve_expr_model(model_id)
        bpath = self._expr_cache_dir(mid) / f"{expr_id}.bin"
        if not bpath.is_file():
            self.get_expression(expr_id, model_id=mid)
        return bpath


# ---------------------------------------------------------------------------
# HTTP Request Handler
# ---------------------------------------------------------------------------
def _safe_resolve(root: Path, rel_path: str) -> Path | None:
    clean = unquote(rel_path).lstrip("/")
    if "\x00" in clean:
        return None
    try:
        resolved_root = root.resolve()
        candidate = (resolved_root / clean).resolve()
        if not candidate.is_relative_to(resolved_root):
            return None
        return candidate
    except Exception:
        return None


def _guess_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in MIME_TYPES:
        return MIME_TYPES[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


class StudioServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address, handler_cls, engine: MotionEngine, expr_engine: NativeExpressionEngine):
        self.engine = engine
        self.expr_engine = expr_engine
        super().__init__(server_address, handler_cls)


class StudioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write(f"[{self.log_date_time_string()}] {self.address_string()} - {fmt % args}\n")

    def _send_bytes(
        self,
        body: bytes,
        content_type: str,
        status: int = HTTPStatus.OK,
        cache_control: str = "no-cache",
        head_only: bool = False,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache_control)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        if not head_only and body:
            self.wfile.write(body)

    def _send_json(self, payload: dict, status: int = HTTPStatus.OK, head_only: bool = False) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(body, "application/json; charset=utf-8", status=status, cache_control="no-cache", head_only=head_only)

    def _send_error_json(self, status: int, message: str, head_only: bool = False) -> None:
        self._send_json({"error": message}, status=status, head_only=head_only)

    def _serve_file(
        self,
        path: Path | None,
        force_mime: str | None = None,
        head_only: bool = False,
        cache_control: str | None = None,
    ) -> None:
        if path is None or not path.is_file():
            self._send_error_json(HTTPStatus.NOT_FOUND, "Not found", head_only=head_only)
            return
        mime = force_mime or _guess_mime(path)
        ext = path.suffix.lower()
        cache = cache_control or (
            "no-cache" if (ext in NO_CACHE_EXTS or path.name == "textures_manifest.json") else "public, max-age=86400"
        )
        size = path.stat().st_size
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", cache)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        if head_only:
            return
        with path.open("rb") as fh:
            while True:
                chunk = fh.read(262144)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def _handle(self, head_only: bool = False) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)
        model_id = (qs.get("model", [DEFAULT_MODEL_ID])[0] or DEFAULT_MODEL_ID).strip()
        engine: MotionEngine = self.server.engine  # type: ignore[attr-defined]

        # 0. Models registry, Warfarin-aligned 9-category catalog & on-demand VFS preparation APIs
        if path == "/api/catalog":
            cat_kind = (qs.get("kind", [""])[0] or "").strip() or None
            cat_q = (qs.get("q", [""])[0] or "").strip() or None
            self._send_json(engine.list_catalog(kind=cat_kind, query=cat_q), head_only=head_only)
            return

        if path.startswith("/api/catalog/item/"):
            item_id = unquote(path[len("/api/catalog/item/"):]).strip("/")
            try:
                node = engine.get_catalog_item(item_id)
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            self._send_json(node, head_only=head_only)
            return

        if path == "/api/models":
            self._send_json(engine.list_models(), head_only=head_only)
            return

        m_prep = re.fullmatch(r"/api/models/(chr_[a-z0-9_]+)/prepare", path)
        if m_prep:
            cid = m_prep.group(1)
            try:
                info = engine.ensure_model(cid)
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"VFS extract error: {exc}", head_only=head_only)
                return
            self._send_json({"ok": True, "model": info}, head_only=head_only)
            return

        if path == "/api/models/rescan":
            try:
                if VFS_PYTHON_EXE.is_file() and VFS_PIPELINE_SCRIPT.is_file():
                    subprocess.run([str(VFS_PYTHON_EXE), "-B", str(VFS_PIPELINE_SCRIPT), "scan", "--force"], check=True)
                engine.reload_full_catalog()
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"VFS scan error: {exc}", head_only=head_only)
                return
            self._send_json(engine.list_models(), head_only=head_only)
            return

        m_port = re.fullmatch(r"/api/portrait/(chr_[a-z0-9_]+)\.png", path)
        if m_port:
            ppath = engine.ensure_portrait(m_port.group(1))
            self._serve_file(ppath, force_mime="image/png", head_only=head_only)
            return

        # Ensure non-default requested operator is prepared if already in VFS catalog
        if model_id != DEFAULT_MODEL_ID and model_id in engine._catalog_by_id and model_id not in engine._models:
            try:
                engine.ensure_model(model_id)
            except Exception:
                pass

        # 0.5 Combat profile API (/api/combat/<model_id>) & combat static pack mount (/combat/<model_id>/...)
        if path.startswith("/api/combat/"):
            cid = unquote(path[len("/api/combat/"):]).strip("/")
            profile = engine.get_combat_profile(cid)
            if profile is None:
                self._send_json(
                    {"available": False, "id": cid, "builtin": cid == DEFAULT_MODEL_ID},
                    status=HTTPStatus.OK,
                    head_only=head_only,
                )
                return
            self._send_json({"available": True, **profile}, head_only=head_only)
            return

        if path.startswith("/combat/"):
            rel = path[len("/combat/"):]
            target = _safe_resolve(COMBAT_DIR, rel)
            self._serve_file(target, head_only=head_only, cache_control="no-cache")
            return

        # 1. Motion APIs
        if path == "/api/motions":
            self._send_json(engine.list_motions(model_id), head_only=head_only)
            return

        if path.startswith("/api/motion/"):
            motion_id = unquote(path[len("/api/motion/"):]).strip("/")
            try:
                meta = engine.get_motion(motion_id, model_id=model_id)
            except ValueError as exc:
                self._send_error_json(HTTPStatus.BAD_REQUEST, str(exc), head_only=head_only)
                return
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Retarget error: {exc}", head_only=head_only)
                return
            self._send_json(meta, head_only=head_only)
            return

        if path.startswith("/api/motion-bin/"):
            motion_id = unquote(path[len("/api/motion-bin/"):]).strip("/")
            try:
                bin_path = engine.get_motion_bin_path(motion_id, model_id=model_id)
            except ValueError as exc:
                self._send_error_json(HTTPStatus.BAD_REQUEST, str(exc), head_only=head_only)
                return
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Binary error: {exc}", head_only=head_only)
                return
            self._serve_file(bin_path, force_mime="application/octet-stream", head_only=head_only, cache_control="no-cache")
            return

        # 1.5 Native Expression APIs
        expr_engine: NativeExpressionEngine = self.server.expr_engine  # type: ignore[attr-defined]
        if path == "/api/expressions":
            self._send_json(expr_engine.list_expressions(model_id), head_only=head_only)
            return

        if path.startswith("/api/expression/"):
            eid = unquote(path[len("/api/expression/"):]).strip("/")
            try:
                meta = expr_engine.get_expression(eid, model_id=model_id)
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Expression error: {exc}", head_only=head_only)
                return
            self._send_json(meta, head_only=head_only)
            return

        if path.startswith("/api/expression-bin/"):
            eid = unquote(path[len("/api/expression-bin/"):]).strip("/")
            try:
                bpath = expr_engine.get_expression_bin_path(eid, model_id=model_id)
            except KeyError as exc:
                self._send_error_json(HTTPStatus.NOT_FOUND, str(exc), head_only=head_only)
                return
            except Exception as exc:
                self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Expression binary error: {exc}", head_only=head_only)
                return
            self._serve_file(bpath, force_mime="application/octet-stream", head_only=head_only, cache_control="no-cache")
            return

        # 2. Fixed & multi-operator asset mounts (assets/ bundled -> cache/operators/ on-demand VFS)
        if path == "/models/si-outfit-v2.glb":
            self._serve_file(MODEL_GLB_PATH, force_mime="model/gltf-binary", head_only=head_only)
            return

        if path.startswith("/models/"):
            rel = path[len("/models/"):]
            target = _safe_resolve(MODELS_DIR, rel)
            if target is not None and target.is_file():
                self._serve_file(target, force_mime="model/gltf-binary", head_only=head_only)
                return
            m_glb = re.fullmatch(r"(chr_[a-z0-9_]+)_uimodel\.glb", rel)
            if m_glb and m_glb.group(1) in engine._catalog_by_id:
                try:
                    engine.ensure_model(m_glb.group(1))
                    target = _safe_resolve(OPERATORS_CACHE_DIR / m_glb.group(1), "uimodel.glb")
                    self._serve_file(target, force_mime="model/gltf-binary", head_only=head_only)
                    return
                except Exception as exc:
                    self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Model extract error: {exc}", head_only=head_only)
                    return
            self._serve_file(target, force_mime="model/gltf-binary", head_only=head_only)
            return

        if path.startswith("/physics/"):
            rel = path[len("/physics/"):]
            target = _safe_resolve(PHYSICS_DIR, rel)
            if target is not None and target.is_file():
                self._serve_file(target, force_mime="application/json; charset=utf-8", head_only=head_only)
                return
            m_phy = re.fullmatch(r"(chr_[a-z0-9_]+)_magicacloth\.json", rel)
            if m_phy and m_phy.group(1) in engine._catalog_by_id:
                try:
                    engine.ensure_model(m_phy.group(1))
                    target = _safe_resolve(OPERATORS_CACHE_DIR / m_phy.group(1), "magicacloth.json")
                    self._serve_file(target, force_mime="application/json; charset=utf-8", head_only=head_only)
                    return
                except Exception as exc:
                    self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Physics extract error: {exc}", head_only=head_only)
                    return
            self._serve_file(target, force_mime="application/json; charset=utf-8", head_only=head_only)
            return

        if path.startswith("/vendor/three/"):
            rel = path[len("/vendor/three/"):]
            self._serve_file(_safe_resolve(VENDOR_THREE_DIR, rel), head_only=head_only)
            return

        if path.startswith("/textures/"):
            rel = path[len("/textures/"):]
            target = _safe_resolve(TEXTURES_DIR, rel)
            if target is not None and target.is_file():
                self._serve_file(target, head_only=head_only)
                return
            m_man = re.fullmatch(r"native_manifest_(chr_[a-z0-9_]+)\.json", rel)
            if m_man and m_man.group(1) in engine._catalog_by_id:
                try:
                    engine.ensure_model(m_man.group(1))
                    target = _safe_resolve(OPERATORS_CACHE_DIR / m_man.group(1), "manifest.json")
                    self._serve_file(target, force_mime="application/json; charset=utf-8", head_only=head_only)
                    return
                except Exception as exc:
                    self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Manifest extract error: {exc}", head_only=head_only)
                    return
            m_tex = re.fullmatch(r"native_(chr_[a-z0-9_]+)/(.+)", rel)
            if m_tex and m_tex.group(1) in engine._catalog_by_id:
                try:
                    engine.ensure_model(m_tex.group(1))
                    target = _safe_resolve(OPERATORS_CACHE_DIR / m_tex.group(1) / "textures", m_tex.group(2))
                    self._serve_file(target, head_only=head_only)
                    return
                except Exception as exc:
                    self._send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, f"Texture extract error: {exc}", head_only=head_only)
                    return
            self._serve_file(target, head_only=head_only)
            return

        # 3. Studio web root
        if path == "/" or path == "":
            self._serve_file(WEB_DIR / "index.html", head_only=head_only)
            return

        target = _safe_resolve(WEB_DIR, path.lstrip("/"))
        if target is not None and target.is_dir():
            target = target / "index.html"
        self._serve_file(target, head_only=head_only)

    def do_GET(self) -> None:
        self._handle(head_only=False)

    def do_POST(self) -> None:
        self._handle(head_only=False)

    def do_HEAD(self) -> None:
        self._handle(head_only=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="chr_0036_jsspsi (祀) Studio standalone server")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8891, help="Bind port (default: 8891)")
    args = parser.parse_args()

    t0 = time.perf_counter()
    engine = MotionEngine()
    expr_engine = NativeExpressionEngine(engine._skeleton, engine._all_gltf_nodes, engine._models)
    dt_ms = (time.perf_counter() - t0) * 1000.0
    summary = engine.list_motions()
    models_summary = engine.list_models()

    server = StudioServer((args.host, args.port), StudioHandler, engine, expr_engine)
    print(
        f"jsspsi-studio server ready on http://{args.host}:{args.port} "
        f"(python={sys.executable}, native={engine._native_mode}, models={len(models_summary['models'])}, motions={summary['total']}, "
        f"expressions={expr_engine.list_expressions()['total']}, default={summary['defaultId']}, init={dt_ms:.0f}ms)",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
