"""Generic Arknights: Endfield per-operator combat pack exporter.

Extracts an operator's authentic weapons, ACL battle/3C animation clips (.motion.npz),
SkillData timings/ranges/cooldowns, skill icons, and Endfield Unity VFX prefabs
into:
  assets/combat/<char_id>/
    combat.json
    models/<weapon>.glb
    motions/skeleton.json
    motions/catalog.json
    motions/<clip>.motion.npz
    vfx/pack.json + tex/*.png + meshes/*.json + icons/*.png

Strictly READ-ONLY on Endfield_Data and unpacked config caches.
"""
from __future__ import annotations

import argparse
import ctypes
import io
import json
import math
import os
import struct
import sys
import zipfile
import zlib
from pathlib import Path

ENDFIELD_TOOL_DIR = Path(os.environ.get("ENDFIELD_TOOL_DIR", r"D:\Mywork\终末地特效解包"))
STUDIO_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ENDFIELD_TOOL_DIR))
sys.path.insert(0, str(STUDIO_DIR))

from PIL import Image  # noqa: E402
import UnityPy  # noqa: E402
from UnityPy.classes.PPtr import PPtr  # noqa: E402
from UnityPy.helpers.ResourceReader import get_resource_data  # noqa: E402

import game_files  # noqa: E402
from decode_endfield_vfs import decode_bundle  # noqa: E402
from export_native_uimodel import load_with_deps, unpack_unity_mesh  # noqa: E402
from export_jsspsi_summons import (  # noqa: E402
    GlbBuilder,
    build_prefab_hierarchy,
    encode_tex_png,
    load_acl_dll,
    pptr_key,
)
from export_endfield_jsspsi import (  # noqa: E402
    CFG_CACHE_DIR,
    GAME_DIR,
    MOUNT_POINT_MAP,
    export_vfx_prefabs,
    vec3_unity_to_three,
)

COMBAT_ROOT = STUDIO_DIR / "assets" / "combat"
CATALOG_JSON_PATH = STUDIO_DIR / "cache" / "operators_catalog.json"

OPERATOR_PRESETS: dict[str, dict] = {
    "chr_0027_tangtang": {
        "nameZh": "汤汤",
        "nameEn": "Tangtang",
        "weaponType": "Pistol",
        "weaponId": "wpn_pistol_0011_refined",
        "weaponMode": "hand",
        "offhandWeaponId": "wpn_pistol_0011_refined",
        "showOnlyInCombat": True,
        "themeColor": 0x0EA5E9,
        "coreColor": 0x67E8F9,
        "skillIcons": {
            "q": "icon_skill_tangtang_01",
            "w": "icon_combo_skill_tangtang_01",
            "r": "icon_ultimate_skill_tangtang_01",
        },
        "clipSources": {
            "tt_atk1": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_attack_01.fbx", "普攻第1段｜双铳连射", "Attack 1", False, "battle"),
            "tt_atk2": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_attack_02.fbx", "普攻第2段｜回旋射击", "Attack 2", False, "battle"),
            "tt_atk3": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_attack_03.fbx", "普攻第3段｜疾步倾泻", "Attack 3", False, "battle"),
            "tt_atk4": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_attack_04.fbx", "普攻第4段｜浪涌双发", "Attack 4", False, "battle"),
            "tt_atk5": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_attack_05.fbx", "普攻第5段｜跃空水弹", "Attack 5", False, "battle"),
            "tt_q": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_normal_skill.fbx", "战技｜潮汐水龙卷", "Skill Q (Tornado)", False, "battle"),
            "tt_w": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_combo_skill.fbx", "连携技｜惊涛水涌", "Combo W (Water Surge)", False, "battle"),
            "tt_r": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_skill_ult.fbx", "终结技｜大洋漩涡", "Ultimate R (Ocean Vortex)", False, "battle"),
            "tt_power": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_power_attack.fbx", "重击｜蓄力水弹", "Power Attack", False, "battle"),
            "tt_idle_b": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_to_idle.fbx", "收枪回待机", "Battle To Idle", False, "battle"),
            "tt_air_atk_start": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_air_atk_start.fbx", "空中攻击｜起手", "Air Attack Start", False, "battle"),
            "tt_air_atk_loop": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_air_atk_loop.fbx", "空中攻击｜循环", "Air Attack Loop", True, "battle"),
            "tt_air_atk_end": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_air_atk_end.fbx", "空中攻击｜落地", "Air Attack End", False, "battle"),
            "tt_dead": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/battle/a_actor_tangtang_battle_dead.fbx", "战败倒地", "Defeated / Dead", False, "battle"),
            "tt_relax": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/3c/a_actor_tangtang_relax_sp_02.fbx", "休闲特殊动作｜循环", "Relax Special (Loop)", True, "featured_menu"),
            "tt_interact_gift": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_receive_gift.fbx", "收礼互动", "Receive Gift", False, "interact"),
            "tt_sit_start": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_sit_start.fbx", "坐下互动｜开始", "Sit Start", False, "interact"),
            "tt_sit_loop": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_sit_loop.fbx", "坐下互动｜循环", "Sit Loop", True, "interact"),
            "tt_sit_sp": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_sit_sp.fbx", "坐下互动｜特殊", "Sit Special", False, "interact"),
            "tt_sit_playcard": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_sit_playcard_loop.fbx", "坐下打牌｜循环", "Sit Play Card Loop", True, "interact"),
            "tt_sit_end": ("assets/beyond/arts/entity/actor/girl/tangtang/animations/interact/a_actor_tangtang_interact_sit_end.fbx", "坐下互动｜结束", "Sit End", False, "interact"),
        },
        "skillFiles": {
            "attack_0": ("chr_0027_tangtang_attack1.json", []),
            "attack_1": ("chr_0027_tangtang_attack2.json", []),
            "attack_2": ("chr_0027_tangtang_attack3.json", []),
            "attack_3": ("chr_0027_tangtang_attack4.json", []),
            "attack_4": ("chr_0027_tangtang_attack5.json", []),
            "q_0": ("chr_0027_tangtang_normal_skill.json", ["chr_0027_tangtang_normal_skill_water_projhit.json"]),
            "w_0": ("chr_0027_tangtang_combo_skill.json", ["chr_0027_tangtang_combo_skill_water.json"]),
            "e_0": ("chr_0027_tangtang_dodge.json", []),
            "r_0": ("chr_0027_tangtang_ultimate_skill.json", ["chr_0027_tangtang_ultimate_skill_1.json"]),
        },
        "skillsMeta": {
            "attack": {
                "labelZh": "普攻",
                "labelEn": "Attack",
                "aimShape": "line",
                "rangeMin": 1.4,
                "rangeMax": 10.0,
                "radius": 0.85,
                "color": 0x0EA5E9,
                "coreColor": 0x67E8F9,
                "stages": [
                    {"clipId": "tt_atk1", "cd": 0.14, "dur": 0.56, "cancelAt": 0.30, "hitAt": 0.14, "range": 8.0, "projectile": True, "muzzleBone": "wep_L", "boltColor": 0x38BDF8},
                    {"clipId": "tt_atk2", "cd": 0.14, "dur": 0.62, "cancelAt": 0.34, "hitAt": 0.18, "range": 10.0, "projectile": True, "muzzleBone": "wep_L", "boltColor": 0x38BDF8},
                    {"clipId": "tt_atk3", "cd": 0.14, "dur": 0.72, "cancelAt": 0.42, "hitAt": 0.17, "range": 10.0, "projectile": True, "muzzleBone": "wep_R", "boltColor": 0x67E8F9},
                    {"clipId": "tt_atk4", "cd": 0.16, "dur": 0.88, "cancelAt": 0.56, "hitAt": 0.25, "range": 10.0, "projectile": True, "muzzleBone": "wep_R", "boltColor": 0x0EA5E9},
                    {"clipId": "tt_atk5", "cd": 0.28, "dur": 1.25, "cancelAt": 0.82, "hitAt": 0.56, "range": 12.0, "projectile": True, "muzzleBone": "wep_L", "boltColor": 0x7DD3FC, "shakeAmp": 0.08, "shakeDur": 0.16},
                ],
            },
            "q": {
                "labelZh": "战技",
                "labelEn": "Skill Q",
                "aimShape": "circle",
                "rangeMin": 1.6,
                "rangeMax": 12.0,
                "radius": 3.2,
                "cd": 1.4,
                "maxCharges": 1,
                "color": 0x0284C7,
                "coreColor": 0x7DD3FC,
                "stages": [
                    {"clipId": "tt_q", "cd": 1.4, "dur": 1.55, "cancelAt": 0.95, "hitAt": 0.36, "range": 12.0, "radius": 3.2, "projectile": True, "muzzleBone": "wep_R", "boltColor": 0x38BDF8, "shakeAmp": 0.10, "shakeDur": 0.20},
                ],
            },
            "w": {
                "labelZh": "连携",
                "labelEn": "Combo W",
                "aimShape": "circle",
                "rangeMin": 1.6,
                "rangeMax": 12.0,
                "radius": 5.0,
                "cd": 10.0,
                "color": 0x06B6D4,
                "coreColor": 0x67E8F9,
                "stages": [
                    {"clipId": "tt_w", "cd": 10.0, "dur": 1.85, "cancelAt": 1.15, "hitAt": 0.45, "range": 12.0, "radius": 5.0, "shakeAmp": 0.14, "shakeDur": 0.24},
                ],
            },
            "e": {
                "labelZh": "突进",
                "labelEn": "Dash E",
                "aimShape": "dash",
                "rangeMin": 2.0,
                "rangeMax": 5.5,
                "radius": 0.8,
                "cd": 1.1,
                "color": 0x38BDF8,
                "coreColor": 0xBAE6FD,
                "stages": [
                    {"clipId": "3c_dash", "cd": 1.1, "dur": 0.56, "cancelAt": 0.40, "hitAt": 0.10, "dashDist": 4.2},
                ],
            },
            "r": {
                "labelZh": "终结技",
                "labelEn": "Ultimate R",
                "aimShape": "circle",
                "rangeMin": 0.0,
                "rangeMax": 12.0,
                "radius": 5.5,
                "cd": 12.0,
                "color": 0x0369A1,
                "coreColor": 0x38BDF8,
                "stages": [
                    {"clipId": "tt_r", "cd": 12.0, "dur": 2.85, "cancelAt": 2.15, "hitAt": 1.55, "range": 12.0, "radius": 5.5, "shakeAmp": 0.22, "shakeDur": 0.36},
                ],
            },
        },
    },
}


def _npy_bytes(shape: tuple[int, ...], descr: str, raw_bytes: bytes) -> bytes:
    """Encode a raw buffer into a valid NumPy .npy v1.0 byte payload without requiring numpy."""
    header = f"{{'descr': '{descr}', 'fortran_order': False, 'shape': {shape!r}, }}"
    preamble = 10  # 6-byte magic + 2-byte version + 2-byte header len
    pad = (-len(header) - preamble - 1) % 64
    header_bytes = (header + (" " * pad) + "\n").encode("latin-1")
    return b"\x93NUMPY\x01\x00" + struct.pack("<H", len(header_bytes)) + header_bytes + raw_bytes


def write_npz(out_path: Path, arrays: list[tuple[str, tuple[int, ...], str, bytes]]) -> None:
    """Write an uncompressed .npz archive readable by numpy.load."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_STORED) as zf:
        for name, shape, descr, raw in arrays:
            zf.writestr(f"{name}.npy", _npy_bytes(shape, descr, raw))


def extract_skeleton_and_crc(game, manifest, char_id: str) -> tuple[dict, dict[int, int]]:
    """Build full Unity Transform skeleton + CRC32 map for an operator UIModel prefab."""
    prefab_path = f"assets/beyond/dynamicassets/gameplay/prefabs/uimodels/{char_id}_uimodel.prefab"
    hits = [a for a in manifest.scan() if a.path.lower() == prefab_path]
    if not hits:
        raise FileNotFoundError(f"UIModel prefab not found: {prefab_path}")
    env = load_with_deps(manifest, game, hits[0].bundle)

    tr_by_key: dict[tuple[str, int], dict] = {}
    root_keys: list[tuple[str, int]] = []
    for o in env.objects:
        if o.type.name == "Transform":
            td = o.read_typetree()
            go_pid = (td.get("m_GameObject") or {}).get("m_PathID")
            go = o.assets_file.objects.get(go_pid) if go_pid else None
            name = go.peek_name() if go else ""
            f_p = td.get("m_Father") or {}
            f_pid = f_p.get("m_PathID", 0)
            f_key = None
            if f_pid:
                try:
                    fo = PPtr(m_FileID=f_p.get("m_FileID", 0), m_PathID=f_pid, assetsfile=o.assets_file).deref()
                    if fo:
                        f_key = (fo.assets_file.name, fo.path_id)
                except Exception:
                    f_key = None
            children_keys = []
            for ch in td.get("m_Children") or []:
                if ch.get("m_PathID"):
                    try:
                        co = PPtr(m_FileID=ch.get("m_FileID", 0), m_PathID=ch["m_PathID"], assetsfile=o.assets_file).deref()
                        if co:
                            children_keys.append((co.assets_file.name, co.path_id))
                    except Exception:
                        pass
            lp = td.get("m_LocalPosition") or {}
            lr = td.get("m_LocalRotation") or {}
            key = (o.assets_file.name, o.path_id)
            tr_by_key[key] = {
                "name": name,
                "father": f_key,
                "children": children_keys,
                "pos": [float(lp.get("x", 0.0)), float(lp.get("y", 0.0)), float(lp.get("z", 0.0))],
                "rot": [float(lr.get("x", 0.0)), float(lr.get("y", 0.0)), float(lr.get("z", 0.0)), float(lr.get("w", 1.0))],
            }
            if f_key is None:
                root_keys.append(key)

    # Prefer the prefab's own Root/<char>_uimodel hierarchy first
    root_keys.sort(key=lambda k: 0 if char_id in tr_by_key[k]["name"].lower() else 1)
    paths: list[str] = [""]
    parents: list[int] = [-1]
    local_pos: list[list[float]] = [[0.0, 0.0, 0.0]]
    local_rot: list[list[float]] = [[0.0, 0.0, 0.0, 1.0]]
    crc_to_idx: dict[int, int] = {}

    def walk(tk: tuple[str, int], p_idx: int, rel_prefix: str) -> None:
        nd = tr_by_key.get(tk)
        if not nd:
            return
        cur_rel = f"{rel_prefix}/{nd['name']}" if rel_prefix else nd["name"]
        idx = len(paths)
        # Strip outer "<char>_uimodel/" prefix so Root/... matches si-native-596 & AnimationClip CRCs
        short_rel = cur_rel.split("/", 1)[1] if "/" in cur_rel else ""
        paths.append(short_rel or nd["name"])
        parents.append(p_idx)
        local_pos.append(nd["pos"])
        local_rot.append(nd["rot"])
        crc_to_idx[zlib.crc32(cur_rel.encode("utf-8")) & 0xFFFFFFFF] = idx
        if short_rel:
            crc_to_idx[zlib.crc32(short_rel.encode("utf-8")) & 0xFFFFFFFF] = idx
        for ck in nd["children"]:
            walk(ck, idx, cur_rel)

    if root_keys:
        walk(root_keys[0], 0, "")

    skel = {
        "paths": paths,
        "parents": parents,
        "local_positions": local_pos,
        "local_rotations": local_rot,
    }
    return skel, crc_to_idx


def _q_norm(q: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    n = math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
    if n < 1e-12:
        return (0.0, 0.0, 0.0, 1.0)
    return (q[0] / n, q[1] / n, q[2] / n, q[3] / n)


def _q_mul(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def _q_inv(q: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    return (-q[0], -q[1], -q[2], q[3])


def _q_rot_vec(q: tuple[float, float, float, float], v: tuple[float, float, float]) -> tuple[float, float, float]:
    qx, qy, qz, qw = q
    vx, vy, vz = v
    tx = 2.0 * (qy * vz - qz * vy)
    ty = 2.0 * (qz * vx - qx * vz)
    tz = 2.0 * (qx * vy - qy * vx)
    return (
        vx + qw * tx + (qy * tz - qz * ty),
        vy + qw * ty + (qz * tx - qx * tz),
        vz + qw * tz + (qx * ty - qy * tx),
    )


def _rotvec_to_q(rx: float, ry: float, rz: float) -> tuple[float, float, float, float]:
    ang = math.sqrt(rx * rx + ry * ry + rz * rz)
    if ang < 1e-8:
        return (0.5 * rx, 0.5 * ry, 0.5 * rz, 1.0)
    ha = 0.5 * ang
    s = math.sin(ha) / ang
    return (rx * s, ry * s, rz * s, math.cos(ha))


def _mat_cols_to_q(cx: tuple[float, float, float], cy: tuple[float, float, float], cz: tuple[float, float, float]) -> tuple[float, float, float, float]:
    m00, m10, m20 = cx
    m01, m11, m21 = cy
    m02, m12, m22 = cz
    tr = m00 + m11 + m22
    if tr > 0.0:
        s = math.sqrt(tr + 1.0) * 2.0
        return _q_norm(((m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s))
    if m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2.0
        return _q_norm((0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s))
    if m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2.0
        return _q_norm(((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s))
    s = math.sqrt(1.0 + m22 - m00 - m11) * 2.0
    return _q_norm(((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s))


_HUMANOID_MUSCLE_MAP: dict[int, tuple[int | None, int | None, int | None]] = {
    1: (65, 64, 63),      # L_Thigh
    2: (76, 75, 74),      # R_Thigh
    3: (None, None, 66),  # L_Calf
    4: (None, None, 77),  # R_Calf
    5: (67, 69, 68),      # L_Foot (twist from L_Calf)
    6: (78, 80, 79),      # R_Foot (twist from R_Calf)
    7: (44, 43, 42),      # Spine
    8: (47, 46, 45),      # Spine1 (Chest)
    9: (50, 49, 48),      # Spine2 (UpperChest)
    10: (53, 52, 51),     # Neck
    11: (56, 55, 54),     # Head
    12: (None, 86, 85),   # L_Clavicle
    13: (None, 95, 94),   # R_Clavicle
    14: (89, 88, 87),     # L_UpperArm
    15: (98, 97, 96),     # R_UpperArm
    16: (None, None, 90), # L_Forearm
    17: (None, None, 99), # R_Forearm
    18: (91, 93, 92),     # L_Hand (twist from L_Forearm)
    19: (100, 102, 101),  # R_Hand (twist from R_Forearm)
    20: (None, None, 70), # L_Toes
    21: (None, None, 81), # R_Toes
}
_TWIST_PARENT_HI: dict[int, int] = {5: 3, 6: 4, 18: 16, 19: 17}


def find_operator_avatar(game, manifest, char_id: str) -> dict | None:
    """Locate and prepare the operator's Unity Avatar metadata for Humanoid muscle decoding."""
    short = char_id.split("_")[-1].lower()
    cand_paths = [
        a for a in manifest.scan()
        if "avatar" in a.path.lower() and (short in a.path.lower() or char_id.lower() in a.path.lower()) and "face" not in a.path.lower() and "ear" not in a.path.lower()
    ]
    cand_paths.sort(key=lambda a: (0 if f"sk_actor_{short}" in a.path.lower() else 1, len(a.path)))
    for a in cand_paths:
        env = load_with_deps(manifest, game, a.bundle)
        for o in env.objects:
            if o.type.name == "Avatar":
                td = o.read_typetree()
                av = td.get("m_Avatar") or {}
                hum = (av.get("m_Human") or {}).get("data") or {}
                hskel = (hum.get("m_Skeleton") or {}).get("data") or {}
                askel = (av.get("m_AvatarSkeleton") or {}).get("data") or {}
                apose = ((av.get("m_AvatarSkeletonPose") or {}).get("data") or {}).get("m_X") or []
                if not hskel or not askel or not apose:
                    continue
                tos = dict(td.get("m_TOS") or [])
                h_idx = hum.get("m_HumanBoneIndex") or []
                hs_arr = av.get("m_HumanSkeletonIndexArray") or []
                h_nodes = hskel.get("m_Node") or []
                axes_arr = hskel.get("m_AxesArray") or []
                a_nodes = askel.get("m_Node") or []
                a_ids = askel.get("m_ID") or []
                h2ai: dict[int, int] = {}
                h2ax: dict[int, dict] = {}
                h2bname: dict[int, str] = {}
                for hi in range(min(22, len(h_idx))):
                    si_h = int(h_idx[hi])
                    if si_h < 0 or si_h >= len(hs_arr):
                        continue
                    ai = int(hs_arr[si_h])
                    ax_id = int(h_nodes[si_h]["m_AxesId"])
                    if ax_id < 0 or ax_id >= len(axes_arr):
                        continue
                    nid = a_ids[ai]
                    bname = (tos.get(nid) or "").rsplit("/", 1)[-1]
                    if not bname:
                        continue
                    h2ai[hi] = ai
                    h2ax[hi] = axes_arr[ax_id]
                    h2bname[hi] = bname
                if 0 not in h2ai:
                    continue
                ai_children: dict[int, list[int]] = {}
                for idx_a, nd in enumerate(a_nodes):
                    ai_children.setdefault(int(nd["m_ParentId"]), []).append(idx_a)
                return {
                    "scale": float(hum.get("m_Scale") or 1.0),
                    "masses": [float(x) for x in (hum.get("m_HumanBoneMass") or [])],
                    "a_nodes": a_nodes,
                    "apose": apose,
                    "ai_children": ai_children,
                    "h2ai": h2ai,
                    "h2ax": h2ax,
                    "h2bname": h2bname,
                }
    return None


def _reconstruct_humanoid_tracks(
    dll,
    clip_dict: dict,
    avatar: dict,
    skel: dict,
    times: list[float],
) -> tuple[dict[int, list[tuple[float, float, float]]], dict[int, list[tuple[float, float, float, float]]]]:
    """Decode ACL FloatBufferData (Humanoid Muscles + RootMotion) into skeleton bone pos/rot frames."""
    acl_buf = clip_dict.get("m_AclCompressedBuffer") or {}
    fb = bytes(acl_buf.get("FloatBufferData") or b"")
    nf = int(acl_buf.get("FloatCurveCount") or 0)
    if not fb or nf <= 0:
        return {}, {}
    gb = (clip_dict.get("m_ClipBindingConstant") or {}).get("genericBindings") or []
    t95_attrs = [int(b["attribute"]) for b in gb if b.get("typeID") == 95]
    if len(t95_attrs) < 103 or len(t95_attrs) != nf:
        return {}, {}
    attr_col = {attr: col for col, attr in enumerate(t95_attrs)}
    if 10 not in attr_col or 42 not in attr_col:
        return {}, {}

    n_frames = len(times)
    times_c = (ctypes.c_float * n_frames)(*times)
    out_buf = (ctypes.c_float * (n_frames * nf))()
    if dll.acl_decode_float1(fb, len(fb), times_c, n_frames, out_buf) != 0:
        return {}, {}

    # Map bone short name -> primary Bip001 skeleton index
    name_to_skel: dict[str, int] = {}
    for si_s, path in enumerate(skel["paths"]):
        short = path.rsplit("/", 1)[-1]
        if "/Bip001" in path and short not in name_to_skel:
            name_to_skel[short] = si_s

    h2ai = avatar["h2ai"]
    h2ax = avatar["h2ax"]
    h2bname = avatar["h2bname"]
    apose = avatar["apose"]
    a_nodes = avatar["a_nodes"]
    ai_children = avatar["ai_children"]
    masses = avatar["masses"]
    scale = avatar["scale"]
    ai2hi = {ai: hi for hi, ai in h2ai.items()}
    ai_0 = h2ai[0]

    # Precompute Avatar skeleton pose tuples & axes quaternions
    def _qt(d): return (float(d["x"]), float(d["y"]), float(d["z"]), float(d["w"]))
    def _vt(d): return (float(d["x"]), float(d["y"]), float(d["z"]))
    apose_q = [_qt(x["q"]) for x in apose]
    apose_p = [_vt(x["t"]) for x in apose]
    ax_cache: dict[int, tuple] = {}
    for hi, ax in h2ax.items():
        ax_cache[hi] = (
            _qt(ax["m_PreQ"]),
            _qt(ax["m_PostQ"]),
            _q_inv(_qt(ax["m_PostQ"])),
            ax["m_Sgn"],
            ax["m_Limit"]["m_Min"],
            ax["m_Limit"]["m_Max"],
            float(ax.get("m_Length") or 0.0),
        )

    # Traverse order inside Bip001 subtree for FK
    fk_order: list[tuple[int, int, int | None]] = []
    bfs = list(ai_children.get(ai_0, []))
    while bfs:
        ai = bfs.pop(0)
        pi = int(a_nodes[ai]["m_ParentId"])
        fk_order.append((ai, pi, ai2hi.get(ai)))
        bfs.extend(ai_children.get(ai, []))

    pos_out: dict[int, list[tuple[float, float, float]]] = {}
    rot_out: dict[int, list[tuple[float, float, float, float]]] = {}
    s_bip = name_to_skel.get(h2bname[0])
    if s_bip is not None:
        pos_out[s_bip] = []
        rot_out[s_bip] = []
    hi_skel: dict[int, int] = {}
    for hi, bname in h2bname.items():
        if hi == 0:
            continue
        si_s = name_to_skel.get(bname)
        if si_s is not None:
            hi_skel[hi] = si_s
            rot_out[si_s] = []

    def _fv(base: int, attr: int | None) -> float:
        if attr is None:
            return 0.0
        col = attr_col.get(attr)
        return float(out_buf[base + col]) if col is not None else 0.0

    def _rad(val: float, mn: float, mx: float, sg: float) -> float:
        return val * (mx if val >= 0.0 else -mn) * sg

    for fi in range(n_frames):
        base = fi * nf
        hi_loc_q: dict[int, tuple[float, float, float, float]] = {}
        for hi, (mxi, myi, mzi) in _HUMANOID_MUSCLE_MAP.items():
            if hi not in ax_cache:
                continue
            pre_q, _, post_inv, sgn, lmin, lmax, _ = ax_cache[hi]
            if hi in _TWIST_PARENT_HI and _TWIST_PARENT_HI[hi] in ax_cache:
                _, _, _, sx_p, min_p, max_p, _ = ax_cache[_TWIST_PARENT_HI[hi]]
                rx = _rad(_fv(base, mxi), float(min_p["x"]), float(max_p["x"]), float(sx_p["x"]))
            else:
                rx = _rad(_fv(base, mxi), float(lmin["x"]), float(lmax["x"]), float(sgn["x"]))
            ry = _rad(_fv(base, myi), float(lmin["y"]), float(lmax["y"]), float(sgn["y"]))
            rz = _rad(_fv(base, mzi), float(lmin["z"]), float(lmax["z"]), float(sgn["z"]))
            q_sw = _rotvec_to_q(0.0, ry, rz)
            q_tw = _rotvec_to_q(rx, 0.0, 0.0)
            q_m = _q_mul(q_tw, q_sw) if hi in _TWIST_PARENT_HI else _q_mul(q_sw, q_tw)
            qloc = _q_norm(_q_mul(_q_mul(pre_q, q_m), post_inv))
            hi_loc_q[hi] = qloc
            if hi in hi_skel:
                rot_out[hi_skel[hi]].append(qloc)

        # FK inside Bip001 frame to recover COM and BodyOrientation
        wp: dict[int, tuple[float, float, float]] = {ai_0: (0.0, 0.0, 0.0)}
        wr: dict[int, tuple[float, float, float, float]] = {ai_0: (0.0, 0.0, 0.0, 1.0)}
        for ai, pi, hi in fk_order:
            lq = hi_loc_q[hi] if (hi is not None and hi in hi_loc_q) else apose_q[ai]
            wr[ai] = _q_mul(wr[pi], lq)
            rx_p, ry_p, rz_p = _q_rot_vec(wr[pi], apose_p[ai])
            px_p, py_p, pz_p = wp[pi]
            wp[ai] = (px_p + rx_p, py_p + ry_p, pz_p + rz_p)

        if s_bip is not None:
            pL_h, pR_h = wp[h2ai[1]], wp[h2ai[2]]
            pL_s, pR_s = wp[h2ai[14]], wp[h2ai[15]]
            ux = 0.5 * (pL_s[0] + pR_s[0]) - 0.5 * (pL_h[0] + pR_h[0])
            uy = 0.5 * (pL_s[1] + pR_s[1]) - 0.5 * (pL_h[1] + pR_h[1])
            uz = 0.5 * (pL_s[2] + pR_s[2]) - 0.5 * (pL_h[2] + pR_h[2])
            un = math.sqrt(ux * ux + uy * uy + uz * uz) or 1.0
            vy = (ux / un, uy / un, uz / un)

            rlx = (pR_h[0] - pL_h[0]) + (pR_s[0] - pL_s[0])
            rly = (pR_h[1] - pL_h[1]) + (pR_s[1] - pL_s[1])
            rlz = (pR_h[2] - pL_h[2]) + (pR_s[2] - pL_s[2])
            # Cross(v_rl, v_y) -> Forward (+Z)
            fx = rly * vy[2] - rlz * vy[1]
            fy = rlz * vy[0] - rlx * vy[2]
            fz = rlx * vy[1] - rly * vy[0]
            fn = math.sqrt(fx * fx + fy * fy + fz * fz) or 1.0
            vz = (fx / fn, fy / fn, fz / fn)
            # Cross(v_y, v_z) -> Right (+X)
            xx = vy[1] * vz[2] - vy[2] * vz[1]
            xy = vy[2] * vz[0] - vy[0] * vz[2]
            xz = vy[0] * vz[1] - vy[1] * vz[0]
            xn = math.sqrt(xx * xx + xy * xy + xz * xz) or 1.0
            vx = (xx / xn, xy / xn, xz / xn)
            q_body_in_hips = _mat_cols_to_q(vx, vy, vz)

            cx, cy, cz, tot_m = 0.0, 0.0, 0.0, 0.0
            for hi, ai in h2ai.items():
                _, q_post, _, _, _, _, b_len = ax_cache[hi]
                dx, dy, dz = _q_rot_vec(_q_mul(wr[ai], q_post), (1.0, 0.0, 0.0))
                px_b, py_b, pz_b = wp[ai]
                m = masses[hi] if hi < len(masses) else 0.0
                cx += m * (px_b + 0.5 * b_len * dx)
                cy += m * (py_b + 0.5 * b_len * dy)
                cz += m * (pz_b + 0.5 * b_len * dz)
                tot_m += m
            if tot_m > 1e-8:
                com = (cx / tot_m, cy / tot_m, cz / tot_m)
            else:
                com = (0.0, 0.0, 0.0)

            r_rq = (_fv(base, 3), _fv(base, 4), _fv(base, 5), _fv(base, 6))
            r_bq = (_fv(base, 10), _fv(base, 11), _fv(base, 12), _fv(base, 13))
            q_hips = _q_norm(_q_mul(_q_mul(r_rq, r_bq), _q_inv(q_body_in_hips)))
            rx_c, ry_c, rz_c = _q_rot_vec(q_hips, com)
            bt = (_fv(base, 7) * scale, _fv(base, 8) * scale, _fv(base, 9) * scale)
            p_hips = (bt[0] - rx_c, bt[1] - ry_c, bt[2] - rz_c)
            pos_out[s_bip].append(p_hips)
            rot_out[s_bip].append(q_hips)

    return pos_out, rot_out


def export_acl_clip_to_npz(
    dll,
    game,
    manifest,
    clip_asset_path: str,
    skel: dict,
    crc_to_idx: dict[int, int],
    out_npz_path: Path,
    avatar: dict | None = None,
) -> tuple[int, float]:
    """Decode one ACL AnimationClip from VFS into compact delta-indexed .motion.npz."""
    hits = [a for a in manifest.scan() if a.path.lower() == clip_asset_path.lower()]
    if not hits:
        raise FileNotFoundError(f"AnimationClip bundle not found: {clip_asset_path}")
    env = load_with_deps(manifest, game, hits[0].bundle)

    clip_dict = None
    for o in env.objects:
        if o.type.name == "AnimationClip":
            clip_dict = o.read_typetree()
            break
    if clip_dict is None:
        raise RuntimeError(f"No AnimationClip found in {clip_asset_path}")

    acl_buf = clip_dict.get("m_AclCompressedBuffer") or {}
    tb = bytes(acl_buf.get("TransformBufferData") or b"")
    n_tracks = int(acl_buf.get("OutputTrackCount") or 0)
    dur = float((clip_dict.get("m_MuscleClip") or {}).get("m_StopTime") or 0.0)
    gb = (clip_dict.get("m_ClipBindingConstant") or {}).get("genericBindings") or []
    rot_paths = list(dict.fromkeys(int(b["path"]) & 0xFFFFFFFF for b in gb if b.get("typeID") == 4 and b.get("attribute") == 2))
    if len(rot_paths) != n_tracks:
        rot_paths = list(dict.fromkeys(int(b["path"]) & 0xFFFFFFFF for b in gb if b.get("typeID") == 4))
    if not tb or n_tracks <= 0 or dur <= 0.0 or len(rot_paths) != n_tracks:
        raise RuntimeError(f"Unsupported or empty ACL clip {clip_asset_path} (tracks={n_tracks}, paths={len(rot_paths)})")

    fps = 30.0
    n_frames = max(2, int(round(dur * fps)) + 1)
    times = [min(dur, i / fps) for i in range(n_frames)]
    times[-1] = dur
    times_c = (ctypes.c_float * n_frames)(*times)
    out_buf = (ctypes.c_float * (n_frames * n_tracks * 10))()
    rc = dll.acl_decode_qvvf(tb, len(tb), times_c, n_frames, out_buf)
    if rc != 0:
        raise RuntimeError(f"acl_decode_qvvf failed rc={rc} for {clip_asset_path}")

    rest_p = skel["local_positions"]
    rest_r = skel["local_rotations"]
    n_skel = len(skel["paths"])

    pos_indices: list[int] = []
    pos_cols: dict[int, list[float]] = {}
    rot_indices: list[int] = []
    rot_cols: dict[int, list[float]] = {}
    scl_indices: list[int] = []
    scl_cols: dict[int, list[float]] = {}

    for ti, pcrc in enumerate(rot_paths):
        s_idx = crc_to_idx.get(pcrc)
        if s_idx is None or s_idx >= n_skel:
            continue
        rp0 = rest_p[s_idx]
        rr0 = rest_r[s_idx]
        p_anim = False
        r_anim = False
        s_anim = False
        p_frames = []
        r_frames = []
        s_frames = []
        for fi in range(n_frames):
            b = (fi * n_tracks + ti) * 10
            qx, qy, qz, qw = out_buf[b], out_buf[b + 1], out_buf[b + 2], out_buf[b + 3]
            px, py, pz = out_buf[b + 4], out_buf[b + 5], out_buf[b + 6]
            sx, sy, sz = out_buf[b + 7], out_buf[b + 8], out_buf[b + 9]
            if not p_anim and (abs(px - rp0[0]) > 1e-5 or abs(py - rp0[1]) > 1e-5 or abs(pz - rp0[2]) > 1e-5):
                p_anim = True
            dot = abs(qx * rr0[0] + qy * rr0[1] + qz * rr0[2] + qw * rr0[3])
            if not r_anim and (1.0 - min(1.0, dot)) > 1e-6:
                r_anim = True
            if not s_anim and (abs(sx - 1.0) > 1e-4 or abs(sy - 1.0) > 1e-4 or abs(sz - 1.0) > 1e-4):
                s_anim = True
            p_frames.append((px, py, pz))
            r_frames.append((qx, qy, qz, qw))
            s_frames.append((sx, sy, sz))

        if p_anim:
            pos_indices.append(s_idx)
            pos_cols[s_idx] = p_frames
        if r_anim:
            rot_indices.append(s_idx)
            rot_cols[s_idx] = r_frames
        if s_anim:
            scl_indices.append(s_idx)
            scl_cols[s_idx] = s_frames

    # Overlay decoded Unity Humanoid Muscle + Bip001 RootMotion tracks when available
    if avatar is not None:
        hum_pos, hum_rot = _reconstruct_humanoid_tracks(dll, clip_dict, avatar, skel, times)
        for s_idx, p_frames in hum_pos.items():
            if s_idx not in pos_cols:
                pos_indices.append(s_idx)
            pos_cols[s_idx] = p_frames
        for s_idx, r_frames in hum_rot.items():
            if s_idx not in rot_cols:
                rot_indices.append(s_idx)
            rot_cols[s_idx] = r_frames
        pos_indices.sort()
        rot_indices.sort()

    # Pack arrays in exact (F, K, C) row-major float32 layout
    pos_base_raw = struct.pack(f"<{n_skel * 3}f", *(c for v in rest_p for c in v))
    rot_base_raw = struct.pack(f"<{n_skel * 4}f", *(c for v in rest_r for c in v))
    scl_base_raw = struct.pack(f"<{n_skel * 3}f", *([1.0, 1.0, 1.0] * n_skel))

    def pack_vals(indices_list: list[int], cols_map: dict, width: int) -> bytes:
        if not indices_list:
            return b""
        buf = []
        for fi in range(n_frames):
            for idx in indices_list:
                buf.extend(cols_map[idx][fi])
        return struct.pack(f"<{len(buf)}f", *buf)

    arrays = [
        ("times", (n_frames,), "<f4", struct.pack(f"<{n_frames}f", *times)),
        ("local_positions_base", (n_skel, 3), "<f4", pos_base_raw),
        ("local_positions_indices", (len(pos_indices),), "<u2", struct.pack(f"<{len(pos_indices)}H", *pos_indices) if pos_indices else b""),
        ("local_positions_values", (n_frames, len(pos_indices), 3), "<f4", pack_vals(pos_indices, pos_cols, 3)),
        ("local_rotations_base", (n_skel, 4), "<f4", rot_base_raw),
        ("local_rotations_indices", (len(rot_indices),), "<u2", struct.pack(f"<{len(rot_indices)}H", *rot_indices) if rot_indices else b""),
        ("local_rotations_values", (n_frames, len(rot_indices), 4), "<f4", pack_vals(rot_indices, rot_cols, 4)),
        ("local_scales_base", (n_skel, 3), "<f4", scl_base_raw),
        ("local_scales_indices", (len(scl_indices),), "<u2", struct.pack(f"<{len(scl_indices)}H", *scl_indices) if scl_indices else b""),
        ("local_scales_values", (n_frames, len(scl_indices), 3), "<f4", pack_vals(scl_indices, scl_cols, 3)),
    ]
    write_npz(out_npz_path, arrays)
    return n_frames, dur


def export_static_weapon_glb(game, manifest, weapon_stem: str, out_glb_path: Path) -> dict:
    """Export a Unity MeshFilter+MeshRenderer weapon prefab to a PBR glTF 2.0 GLB."""
    prefab_path = f"assets/beyond/dynamicassets/gameplay/prefabs/weapons/{weapon_stem.lower()}.prefab"
    hits = [a for a in manifest.scan() if a.path.lower() == prefab_path]
    if not hits:
        raise FileNotFoundError(f"Weapon prefab not found: {prefab_path}")
    env = load_with_deps(manifest, game, hits[0].bundle)

    _, tr_to_node_idx, _, _, gltf_nodes = build_prefab_hierarchy(env, weapon_stem, root_scale=1.0)
    glb = GlbBuilder(weapon_stem)
    glb.nodes = gltf_nodes
    mat_cache: dict[tuple, int] = {}

    def resolve_mat(mp):
        if not mp or not getattr(mp, "path_id", 0):
            return 0
        mobj = mp.deref()
        mkey = (mobj.assets_file.name, mobj.path_id)
        if mkey in mat_cache:
            return mat_cache[mkey]
        td = mobj.read_typetree()
        mname = td.get("m_Name") or "WeaponMat"
        tex_envs = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_TexEnvs") or [])}
        cols = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_Colors") or [])}

        def deref_t(slot_names):
            for sn in slot_names:
                tp = (tex_envs.get(sn) or {}).get("m_Texture") or {}
                pid = tp.get("m_PathID", 0)
                if pid:
                    try:
                        to = PPtr(m_FileID=tp.get("m_FileID", 0), m_PathID=pid, assetsfile=mobj.assets_file).deref()
                        if to and to.type.name == "Texture2D":
                            return to
                    except Exception:
                        pass
            return None

        pbr: dict = {"metallicFactor": 0.45, "roughnessFactor": 0.38}
        mat_def: dict = {"name": mname, "doubleSided": True}
        bc = cols.get("_BaseColor") or cols.get("_Color")
        if bc:
            pbr["baseColorFactor"] = [round(float(bc.get("r", 1)), 4), round(float(bc.get("g", 1)), 4), round(float(bc.get("b", 1)), 4), 1.0]

        base_t = deref_t(("_BaseMap", "_MainTex", "_BaseColorMap"))
        if base_t is not None:
            tidx = glb.add_png_texture(("wb", base_t.path_id), encode_tex_png(base_t, force_opaque=True, max_dim=1024))
            pbr["baseColorTexture"] = {"index": tidx}

        norm_t = deref_t(("_BumpMap", "_NormalMap"))
        if norm_t is not None:
            nidx = glb.add_png_texture(("wn", norm_t.path_id), encode_tex_png(norm_t, force_opaque=True, max_dim=1024))
            mat_def["normalTexture"] = {"index": nidx, "scale": 0.7}

        emis_t = deref_t(("_EmissionMap", "_EmissiveMap"))
        if emis_t is not None:
            eidx = glb.add_png_texture(("we", emis_t.path_id), encode_tex_png(emis_t, force_opaque=True, max_dim=1024))
            mat_def["emissiveTexture"] = {"index": eidx}
            mat_def["emissiveFactor"] = [0.85, 0.92, 1.0]

        mat_def["pbrMetallicRoughness"] = pbr
        idx = len(glb.materials)
        glb.materials.append(mat_def)
        mat_cache[mkey] = idx
        return idx

    # Index MeshFilters and MeshRenderers by Transform key
    mf_by_tr = {}
    mr_by_tr = {}
    for o in env.objects:
        if o.type.name in ("MeshFilter", "MeshRenderer"):
            comp = o.read()
            go = comp.m_GameObject.read()
            for cp in go.m_Components:
                co = cp.deref()
                if co and co.type.name == "Transform":
                    tk = (co.assets_file.name, co.path_id)
                    if o.type.name == "MeshFilter":
                        mf_by_tr[tk] = (comp, go)
                    else:
                        mr_by_tr[tk] = (comp, go)
                    break

    exported = []
    for tk, (mf, go) in mf_by_tr.items():
        if tk not in tr_to_node_idx or tk not in mr_by_tr:
            continue
        gname = go.m_Name.lower()
        if "_vfx_" in gname or ("_lod" in gname and "_lod0" not in gname):
            continue
        mr, _ = mr_by_tr[tk]
        if not getattr(mr, "m_Enabled", True) or not getattr(go, "m_IsActive", True):
            continue
        m = mf.m_Mesh.read()
        sd = getattr(m, "m_StreamData", None)
        if sd and getattr(sd, "size", 0) > 0 and not m.m_VertexData.m_DataSize:
            m.m_VertexData.m_DataSize = get_resource_data(sd.path, m.assets_file, sd.offset, sd.size)
        u = unpack_unity_mesh(m)
        nv = len(u["positions"])
        if nv <= 0:
            continue
        prims = []
        for si, tri_list in enumerate(u["submeshes"]):
            if not tri_list:
                continue
            mat_p = mr.m_Materials[si] if si < len(mr.m_Materials) else None
            mat_idx = resolve_mat(mat_p)
            if glb.materials[mat_idx]["name"].endswith("_depthonly"):
                continue
            attrs = {}
            pos_flat = [c for p in u["positions"] for c in p]
            mins = [min(p[k] for p in u["positions"]) for k in range(3)]
            maxs = [max(p[k] for p in u["positions"]) for k in range(3)]
            attrs["POSITION"] = glb.add_bv_acc(struct.pack(f"<{len(pos_flat)}f", *pos_flat), 34962, 5126, "VEC3", nv, mins, maxs)
            nrm_flat = [c for n in u["normals"] for c in n]
            attrs["NORMAL"] = glb.add_bv_acc(struct.pack(f"<{len(nrm_flat)}f", *nrm_flat), 34962, 5126, "VEC3", nv)
            if u["uv0"]:
                uv0_flat = [c for uv in u["uv0"] for c in uv]
                attrs["TEXCOORD_0"] = glb.add_bv_acc(struct.pack(f"<{len(uv0_flat)}f", *uv0_flat), 34962, 5126, "VEC2", nv)
            max_idx = max(tri_list)
            idx_acc = (
                glb.add_bv_acc(struct.pack(f"<{len(tri_list)}H", *tri_list), 34963, 5123, "SCALAR", len(tri_list))
                if max_idx < 65536
                else glb.add_bv_acc(struct.pack(f"<{len(tri_list)}I", *tri_list), 34963, 5125, "SCALAR", len(tri_list))
            )
            prims.append({"attributes": attrs, "indices": idx_acc, "material": mat_idx, "mode": 4})
        if prims:
            mesh_idx = len(glb.meshes)
            glb.meshes.append({"name": m.m_Name, "primitives": prims})
            glb.nodes[tr_to_node_idx[tk]]["mesh"] = mesh_idx
            exported.append((go.m_Name, nv))

    out_glb_path.parent.mkdir(parents=True, exist_ok=True)
    nbytes = glb.write(out_glb_path)
    return {"file": str(out_glb_path), "bytes": nbytes, "meshes": exported}


def parse_skilldata_recursive(sd_path: Path, is_spawned_child: bool = False) -> dict:
    """Recursively collect VFX events, hit timings, and cast distances from SkillData JSON."""
    if not sd_path.is_file():
        return {"durationSec": 1.0, "hitTimes": [], "vfxEvents": [], "castDistance": 0.0, "cooldownTime": 0.0}
    sd = json.loads(sd_path.read_text("utf-8"))
    cd = sd.get("castData") or {}
    cast_dist = float((cd.get("castDistance") or {}).get("value") or 0.0)
    cooldown = float(cd.get("cooldownTime") or 0.0)
    acts = (sd.get("actionGroupData") or {}).get("timelineActions") or []

    vfx_events = []
    hit_frames = []
    max_ef = 0

    def walk_node(node, sf: int, ef: int):
        if isinstance(node, dict):
            tp = node.get("$type", "")
            if "EffectAction" in tp and isinstance(node.get("effectActionCfg"), dict):
                ec = node["effectActionCfg"]
                ename = (ec.get("effectName") or "").lower()
                if ename and not any(tok in ename for tok in ("lighting", "_cam", "_camera", "_pp", "_widget", "disslove", "dissolve")):
                    mp = int(ec.get("mountPoint") or 0)
                    mount = "target" if is_spawned_child else MOUNT_POINT_MAP.get(mp, "root")
                    dur = max(0.45, (max(ef, sf + 15) - sf) / 30.0)
                    vfx_events.append({
                        "prefab": ename,
                        "startSec": round(sf / 30.0, 4),
                        "endSec": round(sf / 30.0 + min(dur, 4.5), 4),
                        "mount": mount,
                        "offsetPos": vec3_unity_to_three(ec.get("offsetPos"), scale=False),
                        "scale": vec3_unity_to_three(ec.get("scale"), scale=True),
                    })
            elif "DamageAction" in tp or "ChannelingAction" in tp:
                hit_frames.append(round(sf / 30.0, 4))
            for v in node.values():
                walk_node(v, sf, ef)
        elif isinstance(node, list):
            for v in node:
                walk_node(v, sf, ef)

    for act in acts:
        sf = int(act.get("_startFrame", 0))
        ef = int(act.get("_endFrame", sf))
        max_ef = max(max_ef, ef)
        walk_node(act.get("_sequenceActionData") or {}, sf, ef)

    return {
        "sourceFile": sd_path.name,
        "durationSec": round(max_ef / 30.0, 4),
        "castDistance": cast_dist,
        "cooldownTime": cooldown,
        "hitTimes": sorted(set(hit_frames)),
        "vfxEvents": vfx_events,
    }


def extract_skill_icons(game, manifest, icon_names: dict[str, str], icons_dir: Path) -> dict[str, str]:
    """Extract skill PNG icons into icons_dir and return {slot: filename}."""
    icons_dir.mkdir(parents=True, exist_ok=True)
    want = {v.lower(): (k, v) for k, v in icon_names.items()}
    found: dict[str, str] = {}
    for a in manifest.scan():
        pl = a.path.lower()
        if "/skillicon/" not in pl or not pl.endswith(".png"):
            continue
        stem = Path(pl).stem
        if stem not in want:
            continue
        slot, orig = want[stem]
        env = load_with_deps(manifest, game, a.bundle)
        for o in env.objects:
            if o.type.name in ("Texture2D", "Sprite") and (o.peek_name() or "").lower() == stem:
                td = o.parse_as_object()
                out_name = f"{orig}.png"
                td.image.save(icons_dir / out_name)
                found[slot] = out_name
                break
        if len(found) == len(want):
            break
    return found


def export_operator_combat(char_id: str, motions_only: bool = False) -> int:
    preset = OPERATOR_PRESETS.get(char_id)
    if not preset:
        raise ValueError(f"No combat preset defined yet for {char_id}")

    out_dir = COMBAT_ROOT / char_id
    motions_dir = out_dir / "motions"
    models_dir = out_dir / "models"
    vfx_dir = out_dir / "vfx"
    icons_dir = vfx_dir / "icons"
    for d in (out_dir, motions_dir, models_dir, vfx_dir, icons_dir):
        d.mkdir(parents=True, exist_ok=True)

    game = game_files.Game(GAME_DIR)
    manifest = game.manifest()
    dll = load_acl_dll()

    # 1. Skeleton
    print(f"[{char_id}] Extracting native skeleton...")
    skel, crc_to_idx = extract_skeleton_and_crc(game, manifest, char_id)
    (motions_dir / "skeleton.json").write_text(json.dumps(skel, separators=(",", ":")), encoding="utf-8")
    print(f"  Skeleton bones: {len(skel['paths'])}")

    # 2. Weapons
    if not motions_only:
        main_wpn = preset["weaponId"]
        main_glb = models_dir / f"{main_wpn}.glb"
        res_w = export_static_weapon_glb(game, manifest, main_wpn, main_glb)
        print(f"  Exported weapon {main_wpn}.glb: {res_w['bytes']} bytes, meshes={res_w['meshes']}")

    # 3. Decode ACL battle & idle/relax animations (TransformBufferData + Humanoid FloatBufferData)
    avatar = find_operator_avatar(game, manifest, char_id)
    print(f"  Humanoid Avatar loaded: {avatar is not None}")
    motion_rows = []
    for clip_id, (asset_path, title_zh, title_en, loop, cat) in preset["clipSources"].items():
        npz_name = f"{clip_id}.motion.npz"
        n_frames, dur = export_acl_clip_to_npz(dll, game, manifest, asset_path, skel, crc_to_idx, motions_dir / npz_name, avatar=avatar)
        print(f"  Motion {clip_id}: frames={n_frames}, dur={dur:.3f}s")
        motion_rows.append({
            "id": clip_id,
            "name": Path(asset_path).stem,
            "title": title_zh,
            "titleEn": title_en,
            "category": cat,
            "loop": loop,
            "frames": n_frames,
            "duration": round(dur, 4),
            "fps": 30.0,
            "data": npz_name,
        })
    (motions_dir / "catalog.json").write_text(json.dumps(motion_rows, ensure_ascii=False, indent=2), encoding="utf-8")
    if motions_only:
        print(f"DONE (motions-only)! Saved {len(motion_rows)} clips to {motions_dir / 'catalog.json'}")
        return 0

    # 4. Parse SkillData & collect VFX prefabs
    skills_spec: dict[str, dict] = {}
    all_prefabs: list[str] = []
    seen_prefabs: set[str] = set()
    skill_dir = CFG_CACHE_DIR / "SkillData"

    for sk_key, (main_fn, child_fns) in preset["skillFiles"].items():
        spec = parse_skilldata_recursive(skill_dir / main_fn, is_spawned_child=False)
        for ch_fn in child_fns:
            ch = parse_skilldata_recursive(skill_dir / ch_fn, is_spawned_child=True)
            # Align child tornado / water pool / ult vortex after projectile/cast release
            delay_off = 0.35 if sk_key == "q_0" else (0.45 if sk_key == "w_0" else 1.55)
            for ev in ch["vfxEvents"]:
                spec["vfxEvents"].append({
                    **ev,
                    "startSec": round(ev["startSec"] + delay_off, 4),
                    "endSec": round(ev["endSec"] + delay_off, 4),
                })
        # Deduplicate same prefab at same timestamp+mount
        deduped = []
        seen_ev = set()
        for ev in spec["vfxEvents"]:
            k_ev = (ev["prefab"], round(ev["startSec"], 2), ev["mount"])
            if k_ev not in seen_ev:
                seen_ev.add(k_ev)
                deduped.append(ev)
                if ev["prefab"] not in seen_prefabs:
                    seen_prefabs.add(ev["prefab"])
                    all_prefabs.append(ev["prefab"])
        spec["vfxEvents"] = deduped
        skills_spec[sk_key] = spec

    # Add Tangtang's water-hit bursts synced to attack hits
    for atk_k, extra_fx, hit_t in (
        ("attack_0", "p_fxbat_tangtang_attack_01_hit_01", 0.14),
        ("attack_1", "p_fxbat_tangtang_attack_01_hit_01", 0.18),
        ("attack_2", "p_fxbat_tangtang_attack_03_hit_01", 0.17),
        ("attack_4", "p_fxbat_tangtang_attack_05_hit_01", 0.56),
    ):
        if atk_k in skills_spec:
            skills_spec[atk_k]["vfxEvents"].append({
                "prefab": extra_fx,
                "startSec": hit_t,
                "endSec": round(hit_t + 0.75, 4),
                "mount": "target",
                "offsetPos": [0.0, 0.45, 0.0],
                "scale": [1.0, 1.0, 1.0],
            })
            if extra_fx not in seen_prefabs:
                seen_prefabs.add(extra_fx)
                all_prefabs.append(extra_fx)

    print(f"  Exporting {len(all_prefabs)} VFX prefabs...")
    prefabs_out, tex_meta, tex_saved, mesh_saved = export_vfx_prefabs(game, manifest, vfx_dir, all_prefabs)
    # Keep only events whose prefabs were exported with >=1 emitter
    for sk_obj in skills_spec.values():
        sk_obj["vfxEvents"] = [ev for ev in sk_obj["vfxEvents"] if prefabs_out.get(ev["prefab"], {}).get("emitters")]

    icons_saved = extract_skill_icons(game, manifest, preset["skillIcons"], icons_dir)
    print(f"  Icons saved: {icons_saved}")

    pack = {
        "version": 2,
        "character": char_id,
        "engine": {
            "controller": {"speedThresholds": [0.2, 0.8, 1.2, 1.8], "gaitStates": ["Idle", "Walk", "Run", "Sprint"], "hasSpDash": True},
            "skills": skills_spec,
            "icons": icons_saved,
        },
        "texMeta": tex_meta,
        "prefabs": prefabs_out,
    }
    (vfx_dir / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  Saved pack.json ({len(prefabs_out)} prefabs, {len(tex_saved)} textures, {len(mesh_saved)} meshes)")

    # 5. Write high-level combat.json consumed by runtime app.js + renderer.js
    base_url = f"/combat/{char_id}"
    combat_cfg = {
        "version": 1,
        "id": char_id,
        "nameZh": preset["nameZh"],
        "nameEn": preset["nameEn"],
        "weaponType": preset["weaponType"],
        "weaponMode": preset["weaponMode"],
        "showOnlyInCombat": preset["showOnlyInCombat"],
        "weapons": {
            "main": {"url": f"{base_url}/models/{main_wpn}.glb", "bone": "wep_R", "scale": 1.0, "rot": [0, 0, 0]},
            "offhand": {"url": f"{base_url}/models/{preset['offhandWeaponId']}.glb", "bone": "wep_L", "scale": 1.0, "rot": [0, 0, 0]} if preset.get("offhandWeaponId") else None,
        },
        "summons": None,
        "locomotion": {
            "idle": "3c_idle",
            "walk": "3c_walk",
            "run": "3c_run",
            "sprint": "3c_sprint",
            "dash": "3c_dash",
            "speedThresholds": [0.2, 0.8, 1.2, 1.8],
        },
        "vfxBaseUrl": f"{base_url}/vfx",
        "icons": {slot: f"{base_url}/vfx/icons/{fn}" for slot, fn in icons_saved.items()},
        "skills": preset["skillsMeta"],
    }
    (out_dir / "combat.json").write_text(json.dumps(combat_cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"DONE! Saved {out_dir / 'combat.json'}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Export per-operator Endfield combat pack")
    ap.add_argument("--char", default="chr_0027_tangtang", help="Operator ID (e.g. chr_0027_tangtang)")
    ap.add_argument("--motions-only", action="store_true", help="Only re-export motions/skeleton/catalog.json without touching VFX/combat.json")
    args = ap.parse_args()
    return export_operator_combat(args.char, motions_only=args.motions_only)


if __name__ == "__main__":
    raise SystemExit(main())
