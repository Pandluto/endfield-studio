"""Reverse-engineer & extract Arknights: Endfield Jsspsi VFX prefabs, SkillData timings,
skill icons, and AnimatorController locomotion parameters for Jsspsi Studio WebGL runtime.

Strictly READ-ONLY on Endfield_Data and unpacked cache. Writes only under:
  D:\\Mywork\\study-pcg\\jsspsi-studio\\assets\\textures\\vfx_jsspsi\\
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import struct
import sys
import zlib
from collections import deque
from pathlib import Path

ENDFIELD_TOOL_DIR = Path(os.environ.get("ENDFIELD_TOOL_DIR", r"D:\Mywork\终末地特效解包"))
STUDIO_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ENDFIELD_TOOL_DIR))
sys.path.insert(0, str(STUDIO_DIR))

import UnityPy
from UnityPy.classes.PPtr import PPtr
from UnityPy.enums import TextureFormat
from UnityPy.helpers.ResourceReader import get_resource_data

import game_files
from decode_endfield_vfs import decode_bundle
from export_native_uimodel import unpack_unity_mesh

CFG_CACHE_DIR = Path(os.environ.get("ENDFIELD_CFG_CACHE_DIR", str(ENDFIELD_TOOL_DIR / "角色配置缓存" / "887923b9e56e132f2570a25e8c2cf5e971508736")))
GAME_DIR = Path(os.environ.get("ENDFIELD_GAME_DIR", r"D:\Program Files\Hypergryph Launcher\games\Arknights Endfield\Endfield_Data"))
OUT_DIR = STUDIO_DIR / "assets" / "textures" / "vfx_jsspsi"

FLOAT_TEX_FORMATS = {
    TextureFormat.RHalf,
    TextureFormat.RGHalf,
    TextureFormat.RGBAHalf,
    TextureFormat.RFloat,
    TextureFormat.RGFloat,
    TextureFormat.RGBAFloat,
    TextureFormat.ARGBFloat,
    TextureFormat.RGBFloat,
    TextureFormat.RGB9e5Float,
    TextureFormat.BC6H,
}

# Core combat VFX prefabs referenced by Jsspsi's SkillData timelineActions
TARGET_PREFABS = [
    # Attack 1
    "p_fxbat_jsspsi_attack_01_start_01",
    "p_fxbat_jsspsi_attack_01_start_02",
    "p_fxbat_jsspsi_attack_01_start_01_wpn",
    "p_fxbat_jsspsi_attack_01_start_01_smoke",
    "p_fxbat_jsspsi_attack_01_trail",
    "p_fxbat_jsspsi_attack_01_maobi_trail_01",
    "p_fxbat_jsspsi_attack_01_maobi_trail_03",
    "p_fxbat_jsspsi_attack_01_maobi_trail_06",
    "p_fxbat_jsspsi_attack_01_hit",
    # Attack 2
    "p_fxbat_jsspsi_attack_02_start_01",
    "p_fxbat_jsspsi_attack_01_start_02_wpn",
    "p_fxbat_jsspsi_attack_02_01_trail",
    "p_fxbat_jsspsi_attack_02_02_trail",
    "p_fxbat_jsspsi_attack_02_maobi_trail_01",
    "p_fxbat_jsspsi_attack_02_maobi_trail_02",
    "p_fxbat_jsspsi_attack_02_hit",
    # Attack 3
    "p_fxbat_jsspsi_attack_03_start_01_trail",
    "p_fxbat_jsspsi_attack_03_trail",
    "p_fxbat_jsspsi_attack_01_start_03_wpn",
    "p_fxbat_jsspsi_attack_03_maobi_trail_01",
    "p_fxbat_jsspsi_attack_03_start_01_hit",
    # Attack 4
    "p_fxbat_jsspsi_attack_04_maobi_trail_01",
    "p_fxbat_jsspsi_attack_04_start_01_dg",
    "p_fxbat_jsspsi_attack_04_start_02_dg",
    "p_fxbat_jsspsi_attack_04_start_03_dg",
    "p_fxbat_jsspsi_attack_04_start_04_dg",
    "p_fxbat_jsspsi_attack_04_start_05_dg",
    "p_fxbat_jsspsi_attack_04_start_06_dg",
    "p_fxbat_jsspsi_attack_04_start_07_dg",
    "p_fxbat_jsspsi_attack_04_start_07_crack",
    "p_fxbat_jsspsi_attack_04_start_07_hit",
    "p_fxbat_jsspsi_attack_04_idle_01",
    # Attack 5
    "p_fxbat_jsspsi_attack_05_start_02",
    "p_fxbat_jsspsi_attack_05_start_01_wpn",
    "p_fxbat_jsspsi_attack_05_start_01_crack",
    "p_fxbat_jsspsi_attack_05_dash_01_wep_r",
    "p_fxbat_jsspsi_attack_05_idle_01",
    "p_fxbat_jsspsi_attack_05_idle_02",
    "p_fxbat_jsspsi_attack_05_idle_03",
    "p_fxbat_jsspsi_attack_05_idle_04",
    # Q1 & Q2 (Normal Skill)
    "p_fxbat_jsspsi_normal_skill_01_player_trail_root",
    "p_fxbat_jsspsi_normal_skill_01_player_crack_root",
    "p_fxbat_jsspsi_normal_skill_01_player_trail_wep_r",
    "p_fxbat_jsspsi_normal_skill_01_hit_01",
    "p_fxbat_jsspsi_normal_skill_01_buff_loop",
    "p_fxbat_jsspsi_normal_skill_01_hit_01_monster_asset_02_loop",
    "p_fxbat_jsspsi_combo_skill_lingti_start_01",
    "p_fxbat_jsspsi_combo_skill_lingti_start_02_monster",
    "p_fxbat_jsspsi_combo_skill_start_01_qipan",
    "p_fxbat_jsspsi_combo_skill_line_01",
    "p_fxbat_jsspsi_combo_skill_line_02_hit",
    "p_fxbat_jsspsi_combo_skill_lingti_hit",
    "p_fxbat_jsspsi_combo_skill_lingti_hit_02",
    "p_fxbat_jsspsi_normal_skill_02_monster_start_01_xuli",
    "p_fxbat_jsspsi_normal_skill_02_monster_start_02",
    # W (Combo Skill)
    "p_fxbat_jsspsi_combo_skill_new_inklong_player_trail_01",
    "p_fxbat_jsspsi_combo_skill_new_inklong_player_trail_02_wep",
    "p_fxbat_jsspsi_combo_skill_new_inklong_start_01",
    "p_fxbat_jsspsi_combo_skill_new_inklong_start_01_crack",
    "p_fxbat_jsspsi_combo_skill_new_inklong_start_02_crack",
    "p_fxbat_jsspsi_combo_skill_new_inklong_start_asset_01",
    "p_fxbat_jsspsi_combo_skill_new_inklong",
    "p_fxbat_jsspsi_combo_skill_inkkirin_head_01",
    "p_fxbat_jsspsi_combo_skill_inkkirin_head_02",
    "p_fxbat_jsspsi_combo_skill_inkkirin_body_01",
    "p_fxbat_jsspsi_combo_skill_inkkirin_01_vat",
    "p_fxbat_jsspsi_combo_skill_inkkirin_01_end_smoke",
    # E (Dash / Sprint)
    "p_fxbat_jsspsi_dash_trail_02",
    "p_fxbat_jsspsi_sprint_dash_sp_start_08",
    "p_fxbat_jsspsi_sprint_dash_sp_start_09",
    # R (Ultimate Skill)
    "p_fxbat_jsspsi_ult_start",
    "p_fxbat_jsspsi_ult_start_02",
    "p_fxbat_jsspsi_ultskill_start_01",
    "p_fxbat_jsspsi_ultskill_01_hit",
    "p_fxbat_jsspsi_ultskill_Water",
    "p_fxbat_jsspsi_ultskill_end",
    "p_fxbat_jsspsi_ultskill_flowers",
    "p_fxbat_jsspsi_ultskill_scroll",
    "p_fxbat_jsspsi_ultskill_mountain",
    "p_fxbat_jsspsi_ultskill_flower",
    "p_fxbat_jsspsi_ultskill_trail_b",
    "p_fxbat_jsspsi_ultskill_trail_w",
    # Dash / Sword equip
    "p_fxgp_wpn_claym_start_02",
]

SKILL_ICON_NAMES = {
    "q1": "icon_skill_jsspsi_01.png",
    "q2": "icon_skill_jsspsi_02.png",
    "w": "icon_combo_skill_jsspsi_01.png",
    "r": "icon_ultimate_skill_jsspsi_01.png",
    "t1": "icon_talent_jsspsi_01.png",
    "t2": "icon_talent_jsspsi_02.png",
}

MOUNT_POINT_MAP = {
    0: "root",
    52: "target",
    62: "wep_L",
    63: "wep_R",
    84: "wep_L",
    152: "dragon_body",
    153: "dragon_head",
    154: "dragon_head",
    155: "dragon_body",
}


def safe_slug(name: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_.-]+", "_", name).strip("_") or "item"


def load_bundle_env(game, manifest, bidx: int) -> UnityPy.Environment:
    env = UnityPy.Environment()
    _, deps = manifest.bundle(bidx)
    for idx in dict.fromkeys((bidx, *deps)):
        nm, _ = manifest.bundle(idx)
        raw = game.bundle(nm)
        is_dep = idx != bidx
        if raw.startswith((b"UnityFS\0", b"UnityWeb\0", b"UnityRaw\0")):
            env.load_file(raw, name=nm, is_dependency=is_dep)
        else:
            for cn, cd in decode_bundle(raw):
                if env.get_cab(cn) is None:
                    env.load_file(cd, name=cn, is_dependency=is_dep)
    return env


def vec3_unity_to_three(v: dict | None, scale: bool = False) -> list[float]:
    if not isinstance(v, dict):
        return [1.0, 1.0, 1.0] if scale else [0.0, 0.0, 0.0]
    x = float(v.get("x", 0.0))
    y = float(v.get("y", 0.0))
    z = float(v.get("z", 0.0))
    return [x, y, z] if scale else [-x, y, z]


def quat_unity_to_three(q: dict | None) -> list[float]:
    if not isinstance(q, dict):
        return [0.0, 0.0, 0.0, 1.0]
    x = float(q.get("x", 0.0))
    y = -float(q.get("y", 0.0))
    z = -float(q.get("z", 0.0))
    w = float(q.get("w", 1.0))
    n = math.sqrt(x * x + y * y + z * z + w * w) or 1.0
    return [round(x / n, 6), round(y / n, 6), round(z / n, 6), round(w / n, 6)]


def rgba(c: dict | None, default=(1.0, 1.0, 1.0, 1.0)) -> list[float]:
    if not isinstance(c, dict):
        return list(default)
    return [
        round(float(c.get("r", default[0])), 4),
        round(float(c.get("g", default[1])), 4),
        round(float(c.get("b", default[2])), 4),
        round(float(c.get("a", default[3])), 4),
    ]


def eval_unity_curve(curve_dict: dict | None, u: float) -> float:
    keys = (curve_dict or {}).get("m_Curve") or []
    if not keys:
        return 1.0
    if u <= keys[0]["time"]:
        return float(keys[0]["value"])
    if u >= keys[-1]["time"]:
        return float(keys[-1]["value"])
    for i in range(1, len(keys)):
        k0, k1 = keys[i - 1], keys[i]
        t0, t1 = float(k0["time"]), float(k1["time"])
        if u <= t1:
            dt = t1 - t0
            if dt <= 1e-6:
                return float(k1["value"])
            s = (u - t0) / dt
            s2 = s * s
            s3 = s2 * s
            h00 = 2 * s3 - 3 * s2 + 1
            h10 = s3 - 2 * s2 + s
            h01 = -2 * s3 + 3 * s2
            h11 = s3 - s2
            return float(
                h00 * k0["value"]
                + h10 * k0.get("outSlope", 0.0) * dt
                + h01 * k1["value"]
                + h11 * k1.get("inSlope", 0.0) * dt
            )
    return float(keys[-1]["value"])


def extract_minmax_curve(mc: dict | None, default_val: float = 1.0) -> dict:
    if not isinstance(mc, dict):
        return {"mode": 0, "v0": default_val, "v1": default_val}
    state = int(mc.get("minMaxState", 0))
    scalar = float(mc.get("scalar", default_val))
    min_scalar = float(mc.get("minScalar", scalar))
    if state in (1, 2):  # Curve or RandomBetweenTwoCurves (sample 9 points)
        samples = [round(eval_unity_curve(mc.get("maxCurve"), i / 8.0) * scalar, 4) for i in range(9)]
        return {"mode": 1, "samples": samples}
    if state == 3:
        return {"mode": 3, "v0": round(min_scalar, 4), "v1": round(scalar, 4)}
    return {"mode": 0, "v0": round(scalar, 4), "v1": round(scalar, 4)}


def extract_gradient(gdict: dict | None) -> dict | None:
    if not isinstance(gdict, dict):
        return None
    n_c = int(gdict.get("m_NumColorKeys", 0))
    n_a = int(gdict.get("m_NumAlphaKeys", 0))
    ck = []
    for i in range(min(8, n_c)):
        kv = gdict.get(f"key{i}") or {}
        ct = float(gdict.get(f"ctime{i}", 0)) / 65535.0
        ck.append([round(ct, 4), round(kv.get("r", 1), 4), round(kv.get("g", 1), 4), round(kv.get("b", 1), 4)])
    ak = []
    for i in range(min(8, n_a)):
        kv = gdict.get(f"key{i}") or {}
        at = float(gdict.get(f"atime{i}", 0)) / 65535.0
        ak.append([round(at, 4), round(kv.get("a", 1), 4)])
    return {"colorKeys": ck or [[0, 1, 1, 1], [1, 1, 1, 1]], "alphaKeys": ak or [[0, 1], [1, 1]]}


def extract_engine_spec(game, manifest) -> dict:
    anim_cfg = json.loads((CFG_CACHE_DIR / "AnimationConfig" / "anim_cfg_chr_0036_jsspsi.json").read_text("utf-8"))
    ed = anim_cfg.get("extraData") or {}

    # Inspect AC_chr_0036_jsspsi.controller transitions and blend thresholds
    ctrl_info = {
        "speedThresholds": [0.2, 0.8, 1.2, 1.8],
        "gaitStates": ["Idle", "Walk", "Run", "Sprint"],
        "strafeAngleHorizontalThresholdDeg": float(ed.get("_strafeAngleHorizontalThresholdDeg", 65.0)),
        "strafeAngleThresholdDeg": float(ed.get("_strafeAngleThresholdDeg", 115.0)),
        "strafeAngleSmoothSpeed": float(ed.get("_strafeAngleSmoothSpeed", 0.25)),
        "strafeMagnitudeSmoothSpeed": float(ed.get("_strafeMagnitudeSmoothSpeed", 0.10)),
        "jumpStartBlendInTime": float(ed.get("jumpStartBlendInTime", 0.05)),
        "hasSpDash": bool(ed.get("hasSpDash", True)),
        "weaponVisibleBone": "wep_L",
    }

    # Parse SkillData timeline events for every combat skill (30 fps)
    skill_files = {
        "attack_0": "chr_0036_jsspsi_attack1.json",
        "attack_1": "chr_0036_jsspsi_attack2.json",
        "attack_2": "chr_0036_jsspsi_attack3.json",
        "attack_3": "chr_0036_jsspsi_attack4.json",
        "attack4_range": "chr_0036_jsspsi_attack4_abilityrange.json",
        "attack_4": "chr_0036_jsspsi_attack5.json",
        "q_0": "chr_0036_jsspsi_normal_skill.json",
        "q_range": "chr_0036_jsspsi_normal_skill_abilityrange_1.json",
        "q_1": "chr_0036_jsspsi_normal_skill_1.json",
        "q_2": "chr_0036_jsspsi_normal_skill_2.json",
        "w_0": "chr_0036_jsspsi_combo_skill.json",
        "w_range0": "chr_0036_jsspsi_combo_skill_abilityrange.json",
        "w_range": "chr_0036_jsspsi_combo_skill_abilityrange_1.json",
        "r_0": "chr_0036_jsspsi_ultimate_skill.json",
        "r_range": "chr_0036_jsspsi_ultimate_skill_abilityrange.json",
    }
    skills_spec = {}
    for sk_key, fn in skill_files.items():
        fp = CFG_CACHE_DIR / "SkillData" / fn
        if not fp.exists():
            continue
        sd = json.loads(fp.read_text("utf-8"))
        acts = (sd.get("actionGroupData") or {}).get("timelineActions") or []
        vfx_events = []
        max_end_frame = 0
        hit_frames = []
        for act in acts:
            sf = int(act.get("_startFrame", 0))
            ef = int(act.get("_endFrame", sf))
            max_end_frame = max(max_end_frame, ef)
            seq = act.get("_sequenceActionData") or {}
            for ad in seq.get("actionData") or []:
                if not isinstance(ad, dict):
                    continue
                tp = ad.get("$type", "")
                if "EffectAction" in tp and ad.get("effectActionCfg"):
                    ec = ad["effectActionCfg"]
                    ename = (ec.get("effectName") or "").lower()
                    if not ename or "lighting" in ename or "_cam" in ename or "_pp" in ename or "_widget" in ename:
                        continue
                    mp = int(ec.get("mountPoint", 0))
                    vfx_events.append({
                        "prefab": ename,
                        "startSec": round(sf / 30.0, 4),
                        "endSec": round(max(ef, sf + 12) / 30.0, 4),
                        "mount": MOUNT_POINT_MAP.get(mp, "root"),
                        "offsetPos": vec3_unity_to_three(ec.get("offsetPos"), scale=False),
                        "scale": vec3_unity_to_three(ec.get("scale"), scale=True),
                    })
                elif "DamageAction" in tp or "ChannelingAction" in tp:
                    hit_frames.append(round(sf / 30.0, 4))
        skills_spec[sk_key] = {
            "sourceFile": fn,
            "durationSec": round(max_end_frame / 30.0, 4),
            "hitTimes": sorted(set(hit_frames)),
            "vfxEvents": vfx_events,
        }

    # Enrich Attack 1..5 with forward hit impacts & missing sword/ink trails
    target_set = {p.lower() for p in TARGET_PREFABS}
    def add_fx(sk_id: str, prefab: str, start_sec: float, dur: float = 0.7, mount: str = "target", offset_pos: list[float] | None = None):
        if sk_id in skills_spec and prefab in target_set:
            skills_spec[sk_id]["vfxEvents"].append({
                "prefab": prefab,
                "startSec": round(start_sec, 4),
                "endSec": round(start_sec + dur, 4),
                "mount": mount,
                "offsetPos": offset_pos or [0.0, 0.0, 0.0],
                "scale": [1.0, 1.0, 1.0],
            })

    # E (Dash) Endfield VFX spec
    skills_spec["e_0"] = {"sourceFile": "dash_vfx", "durationSec": 0.75, "hitTimes": [], "vfxEvents": []}
    add_fx("e_0", "p_fxbat_jsspsi_dash_trail_02", 0.0, 0.65, "root")
    add_fx("e_0", "p_fxbat_jsspsi_sprint_dash_sp_start_08", 0.0, 0.70, "root")
    add_fx("e_0", "p_fxbat_jsspsi_sprint_dash_sp_start_09", 0.05, 0.65, "root")

    if "attack_0" in skills_spec:
        add_fx("attack_0", "p_fxbat_jsspsi_attack_01_trail", 0.1333, 0.45, "wep_R")
        ht0 = (skills_spec["attack_0"].get("hitTimes") or [0.2])[0]
        add_fx("attack_0", "p_fxbat_jsspsi_attack_01_hit", ht0, 0.65, "target")
    if "attack_1" in skills_spec:
        add_fx("attack_1", "p_fxbat_jsspsi_attack_02_01_trail", 0.08, 0.45, "wep_R")
        add_fx("attack_1", "p_fxbat_jsspsi_attack_02_02_trail", 0.16, 0.45, "wep_R")
        for ht in skills_spec["attack_1"].get("hitTimes") or [0.1667]:
            add_fx("attack_1", "p_fxbat_jsspsi_attack_02_hit", ht, 0.65, "target")
    if "attack_2" in skills_spec:
        for ev in skills_spec["attack_2"]["vfxEvents"]:
            if ev["prefab"] == "p_fxbat_jsspsi_attack_03_start_01_hit":
                ev["mount"] = "target"
        add_fx("attack_2", "p_fxbat_jsspsi_attack_03_trail", 0.1333, 0.55, "wep_R")
    if "attack_3" in skills_spec:
        existing_a3 = set()
        for ev in skills_spec["attack_3"]["vfxEvents"]:
            if ev["prefab"] in ("p_fxbat_jsspsi_attack_04_start_07_dg", "p_fxbat_jsspsi_attack_04_start_07_hit", "p_fxbat_jsspsi_attack_04_start_07_crack"):
                ev["mount"] = "target"
            existing_a3.add(ev["prefab"])
        add_fx("attack_3", "p_fxbat_jsspsi_attack_04_maobi_trail_01", 0.06, 0.55, "wep_R")
        for idx_dg, dg_name in enumerate(("p_fxbat_jsspsi_attack_04_start_01_dg", "p_fxbat_jsspsi_attack_04_start_02_dg", "p_fxbat_jsspsi_attack_04_start_03_dg", "p_fxbat_jsspsi_attack_04_start_04_dg")):
            add_fx("attack_3", dg_name, 0.06 + idx_dg * 0.075, 0.5, "forward")
        if "attack4_range" in skills_spec:
            for ev in skills_spec["attack4_range"]["vfxEvents"]:
                if ev["prefab"] in target_set and ev["prefab"] not in existing_a3:
                    skills_spec["attack_3"]["vfxEvents"].append({**ev, "mount": "target"})
                    existing_a3.add(ev["prefab"])
    if "attack_4" in skills_spec:
        for ev in skills_spec["attack_4"]["vfxEvents"]:
            if ev["prefab"] in ("p_fxbat_jsspsi_attack_05_start_01_wpn", "p_fxbat_jsspsi_attack_05_start_02", "p_fxbat_jsspsi_attack_05_start_01_crack"):
                ev["mount"] = "forward"

    # Merge Q1 abilityrange forward hit + Ink Phantom BuffData attachments into q_0 & q_1
    if "q_range" in skills_spec and "q_0" in skills_spec:
        for ev in skills_spec["q_range"]["vfxEvents"]:
            if ev["prefab"] in target_set:
                skills_spec["q_0"]["vfxEvents"].append({
                    **ev,
                    "startSec": round(ev["startSec"] + 0.30, 4),
                    "endSec": round(ev["endSec"] + 0.30, 4),
                    "mount": "target",
                })
    add_fx("q_0", "p_fxbat_jsspsi_combo_skill_lingti_start_01", 0.28, 2.4, "target", [0.0, 0.85, 0.0])
    add_fx("q_0", "p_fxbat_jsspsi_combo_skill_lingti_start_02_monster", 0.28, 2.2, "target", [0.0, 0.85, 0.0])
    add_fx("q_0", "p_fxbat_jsspsi_combo_skill_start_01_qipan", 0.26, 2.6, "target")
    add_fx("q_0", "p_fxbat_jsspsi_combo_skill_line_01", 0.28, 2.2, "root")
    add_fx("q_0", "p_fxbat_jsspsi_normal_skill_01_buff_loop", 0.34, 2.3, "target")
    add_fx("q_0", "p_fxbat_jsspsi_normal_skill_01_hit_01_monster_asset_02_loop", 0.32, 2.3, "target")
    # Stage 2 (Q2): accumulate & pulse phantom (keeps phantom alive for Q3!)
    add_fx("q_1", "p_fxbat_jsspsi_combo_skill_lingti_hit", 0.12, 1.3, "target")
    add_fx("q_1", "p_fxbat_jsspsi_combo_skill_lingti_start_02_monster", 0.14, 1.6, "target", [0.0, 0.85, 0.0])
    # Stage 3 (Q3): xianjing_inkboom detonation finisher
    if "q_2" not in skills_spec:
        skills_spec["q_2"] = {"sourceFile": "chr_0036_jsspsi_normal_skill_2.json", "durationSec": 1.8, "hitTimes": [0.22], "vfxEvents": []}
    add_fx("q_2", "p_fxbat_jsspsi_combo_skill_lingti_hit_02", 0.10, 1.5, "target")
    add_fx("q_2", "p_fxbat_jsspsi_combo_skill_line_02_hit", 0.12, 0.95, "root")
    add_fx("q_2", "p_fxbat_jsspsi_combo_skill_inkkirin_01_end_smoke", 0.16, 1.5, "target")
    add_fx("q_2", "p_fxbat_jsspsi_normal_skill_02_monster_start_02", 0.18, 1.4, "target")
    add_fx("q_2", "p_fxbat_jsspsi_normal_skill_01_player_trail_wep_r", 0.12, 0.8, "wep_R")
    add_fx("q_2", "p_fxbat_jsspsi_normal_skill_01_player_crack_root", 0.20, 1.2, "root")

    # Merge abilityrange VFX into w_0 (with cast delay) and r_0
    if "w_range0" in skills_spec and "w_0" in skills_spec:
        for ev in skills_spec["w_range0"]["vfxEvents"]:
            if ev["prefab"] in target_set:
                skills_spec["w_0"]["vfxEvents"].append({
                    **ev,
                    "startSec": round(ev["startSec"] + 0.12, 4),
                    "endSec": round(ev["endSec"] + 0.12, 4),
                    "mount": "forward",
                })
    if "w_range" in skills_spec and "w_0" in skills_spec:
        for ev in skills_spec["w_range"]["vfxEvents"]:
            if ev["prefab"] in target_set and ev["prefab"] != "p_fxbat_jsspsi_combo_skill_inkkirin_01_vat":
                mnt = ev.get("mount") if ev.get("mount") in ("dragon_head", "dragon_body") else "forward"
                skills_spec["w_0"]["vfxEvents"].append({
                    **ev,
                    "startSec": round(ev["startSec"] + 0.18, 4),
                    "endSec": round(ev["endSec"] + 0.18, 4),
                    "mount": mnt,
                })
        add_fx("w_0", "p_fxbat_jsspsi_combo_skill_new_inklong", 0.08, 2.85, "root")
        add_fx("w_0", "p_fxbat_jsspsi_combo_skill_inkkirin_01_vat", 0.18, 2.6, "target")
        add_fx("w_0", "p_fxbat_jsspsi_combo_skill_inkkirin_01_end_smoke", 1.73, 1.5, "target")
    if "r_range" in skills_spec and "r_0" in skills_spec:
        # Align ult_start (-0.25s) so its 0.2-0.45s internal emitter delays erupt across 0.72-1.42s (visible at ~0.85s)
        for ev in skills_spec["r_0"]["vfxEvents"]:
            if ev["prefab"] == "p_fxbat_jsspsi_ult_start":
                ev["startSec"] = round(max(0.0, ev["startSec"] - 0.25), 4)
                ev["endSec"] = round(max(0.2, ev["endSec"] - 0.25), 4)
        for ev in skills_spec["r_range"]["vfxEvents"]:
            if ev["prefab"] in {p.lower() for p in TARGET_PREFABS}:
                # Align abilityrange internal prefab windup delays (0.3-0.5s) with si_017 hitAt=2.10s / dur=4.55s
                shift = -0.35 if ev["prefab"] in ("p_fxbat_jsspsi_ultskill_start_01", "p_fxbat_jsspsi_ultskill_water") else -0.25
                skills_spec["r_0"]["vfxEvents"].append({
                    **ev,
                    "startSec": round(max(0.0, ev["startSec"] + shift), 4),
                    "endSec": round(max(0.2, ev["endSec"] + shift), 4),
                    "mount": "target",
                })
        add_fx("r_0", "p_fxbat_jsspsi_ultskill_trail_b", 0.85, 2.2, "target")
        add_fx("r_0", "p_fxbat_jsspsi_ultskill_trail_w", 1.75, 2.0, "target")
        add_fx("r_0", "p_fxbat_jsspsi_ultskill_scroll", 0.22, 3.6, "target")
        add_fx("r_0", "p_fxbat_jsspsi_ultskill_mountain", 0.30, 3.5, "target")
        add_fx("r_0", "p_fxbat_jsspsi_ultskill_flower", 2.55, 2.0, "target")

    # Deduplicate same-prefab/same-time VFX triggers and filter late post-cancel sheathe/idle events
    for sk_id, sk_obj in skills_spec.items():
        deduped = []
        seen_ev = set()
        is_atk = sk_id.startswith("attack_")
        for ev in sorted(sk_obj.get("vfxEvents") or [], key=lambda e: e.get("startSec", 0.0)):
            pf = ev.get("prefab", "")
            st = float(ev.get("startSec", 0.0))
            if pf == "p_fxgp_wpn_claym_start_02":
                continue
            if is_atk and st > 2.2:
                continue
            key = (pf, round(st, 1))
            if key in seen_ev:
                continue
            seen_ev.add(key)
            deduped.append(ev)
        sk_obj["vfxEvents"] = deduped

    # Export skill icons
    icon_dir = OUT_DIR / "icons"
    icon_dir.mkdir(parents=True, exist_ok=True)
    icon_bundles = {}
    for a in manifest.scan():
        bn = Path(a.path).name.lower()
        if bn in SKILL_ICON_NAMES.values():
            icon_bundles[bn] = (a.path, a.bundle)
    if icon_bundles:
        bset = sorted({b for _, b in icon_bundles.values()})
        for bidx in bset:
            env = load_bundle_env(game, manifest, bidx)
            for pth, ptr in env.container.items():
                bn = Path(pth).name.lower()
                if bn in icon_bundles:
                    obj = ptr.deref()
                    if obj.type.name in ("Texture2D", "Sprite"):
                        img = obj.parse_as_object().image
                        img.save(icon_dir / bn)

    return {"controller": ctrl_info, "skills": skills_spec, "icons": SKILL_ICON_NAMES}


def export_vfx_prefabs(game, manifest, out_dir: Path, prefab_names: list[str]) -> tuple[dict, dict, dict, dict]:
    """Extract Unity ParticleSystem / MeshRenderer / LineRenderer prefabs, textures, and meshes."""
    out_dir.mkdir(parents=True, exist_ok=True)
    tex_dir = out_dir / "tex"
    mesh_dir = out_dir / "meshes"
    tex_dir.mkdir(exist_ok=True)
    mesh_dir.mkdir(exist_ok=True)

    by_stem = {}
    for a in manifest.scan():
        pl = a.path.lower()
        if pl.endswith(".prefab") and "/effects/" in pl:
            by_stem[Path(pl).stem] = (a.path, a.bundle)

    tex_saved = {}
    tex_meta = {}
    mesh_saved = {}
    prefabs_out = {}

    def save_texture(tex_obj) -> str | None:
        key = f"{safe_slug(tex_obj.peek_name() or 'tex')}_{tex_obj.assets_file.name}_{tex_obj.path_id}"
        if key in tex_saved:
            return tex_saved[key]
        try:
            td = tex_obj.parse_as_object()
            td2 = tex_obj.parse_as_dict()
            ws = td2.get("m_TextureSettings") or {}
            wrap = [int(ws.get("m_WrapU", 0)), int(ws.get("m_WrapV", 0))]
            if getattr(td, "m_TextureFormat", None) in FLOAT_TEX_FORMATS:
                return None
            img = td.image
            if img.width <= 1 and img.height <= 1:
                return None
            rgba_img = img.convert("RGBA")
            extrema_a = rgba_img.getextrema()[3]
            has_alpha = extrema_a[0] < 128
            white_bg = False
            if not has_alpha:
                w, h = rgba_img.size
                corners = [rgba_img.getpixel((0, 0)), rgba_img.getpixel((w - 1, 0)), rgba_img.getpixel((0, h - 1)), rgba_img.getpixel((w - 1, h - 1))]
                edge_luma = sum(max(c[0], c[1], c[2]) for c in corners) / 4.0
                white_bg = edge_luma > 135.0
            # Keep deterministic short filename using hash
            h_hex = hashlib.md5(key.encode("utf-8")).hexdigest()[:8]
            fname = f"{safe_slug(tex_obj.peek_name() or 'tex')[:42]}_{h_hex}.png"
            img.save(tex_dir / fname)
            tex_saved[key] = fname
            tex_meta[fname] = {"hasAlpha": has_alpha, "whiteBg": white_bg, "wrap": wrap}
            return fname
        except Exception:
            return None

    def save_mesh(mesh_obj) -> str | None:
        key = f"{mesh_obj.assets_file.name}_{mesh_obj.path_id}"
        if key in mesh_saved:
            return mesh_saved[key]
        try:
            md = mesh_obj.parse_as_object()
            sd = getattr(md, "m_StreamData", None)
            if sd and getattr(sd, "size", 0) > 0 and not md.m_VertexData.m_DataSize:
                md.m_VertexData.m_DataSize = get_resource_data(sd.path, md.assets_file, sd.offset, sd.size)
            u = unpack_unity_mesh(md)
            tris = []
            for sm in u.get("submeshes") or []:
                tris.extend(sm)
            pos = [round(c, 5) for v in u["positions"] for c in v]
            uv0 = [round(c, 5) for v in (u["uv0"] or [(0.0, 0.0)] * len(u["positions"])) for c in v]
            cols = [round(c, 4) for v in (u["colors"] or []) for c in v]
            if not pos or not tris:
                return None
            h = hashlib.md5(key.encode("utf-8")).hexdigest()[:8]
            fname = f"{safe_slug(mesh_obj.peek_name() or 'mesh')[:40]}_{h}.json"
            payload = {"p": pos, "u": uv0, "i": tris}
            if cols:
                payload["c"] = cols
            (mesh_dir / fname).write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
            mesh_saved[key] = fname
            return fname
        except Exception:
            return None

    def deref(ptr_dict, assetsfile):
        if not isinstance(ptr_dict, dict) or not ptr_dict.get("m_PathID"):
            return None
        try:
            return PPtr(m_FileID=ptr_dict["m_FileID"], m_PathID=ptr_dict["m_PathID"], assetsfile=assetsfile).deref()
        except Exception:
            return None

    for stem in prefab_names:
        entry = by_stem.get(stem.lower())
        if not entry:
            print(f"[SKIP] not found in VFS: {stem}")
            continue
        asset_path, bidx = entry
        env = load_bundle_env(game, manifest, bidx)
        ptr = next((p for pth, p in env.container.items() if pth.lower() == asset_path.lower()), None)
        if not ptr:
            continue
        root_go = ptr.deref()
        af = root_go.assets_file

        # Find root Transform via root_go's component list
        root_gd = root_go.parse_as_dict()
        root_tf = None
        for comp in root_gd.get("m_Component", []):
            co = deref(comp.get("component"), af)
            if co and co.type.name == "Transform":
                root_tf = co
                break
        if not root_tf:
            continue

        nodes = []
        tf_to_idx = {}
        crc_to_idx = {}
        emitters = []

        def extract_material_info(mat_ptrs, owner_af):
            for mptr in mat_ptrs:
                mat_obj = deref(mptr, owner_af)
                if not mat_obj or mat_obj.type.name != "Material":
                    continue
                md = mat_obj.parse_as_dict()
                sp = md.get("m_SavedProperties") or {}
                floats = dict(sp.get("m_Floats") or [])
                cols = dict(sp.get("m_Colors") or [])
                texs = {}
                uv_xform = {}
                for tslot, tv in sp.get("m_TexEnvs") or []:
                    norm_slot = "_MainTex" if tslot in ("_BaseMap", "_BaseColorMap") and "_MainTex" not in texs else tslot
                    if norm_slot not in ("_MainTex", "_MaskTex", "_DisturbTex1", "_DissolveTex", "_BlendTex"):
                        continue
                    tobj = deref(tv.get("m_Texture"), mat_obj.assets_file)
                    if tobj and tobj.type.name in ("Texture2D", "Sprite"):
                        fn = save_texture(tobj)
                        if fn:
                            texs[norm_slot] = fn
                            uv_xform[norm_slot] = [
                                round(float((tv.get("m_Scale") or {}).get("x", 1.0)), 4),
                                round(float((tv.get("m_Scale") or {}).get("y", 1.0)), 4),
                                round(float((tv.get("m_Offset") or {}).get("x", 0.0)), 4),
                                round(float((tv.get("m_Offset") or {}).get("y", 0.0)), 4),
                            ]
                if texs:
                    uv_spd = cols.get("_BlendTexUVSpeed") or {}
                    dis_spd = cols.get("_DissolveUVSpeed") or {}
                    dst_spd = cols.get("_DisturbUVSpeed") or cols.get("_Disturb1UVSpeed") or {}
                    main_spd = cols.get("_MainTexUVSpeed") or {}
                    return {
                        "name": md.get("m_Name", ""),
                        "blendMode": int(round(floats.get("_BlendMode", 0))),
                        "srcBlend": int(round(floats.get("_SrcBlend", 1))),
                        "dstBlend": int(round(floats.get("_DstBlend", 10))),
                        "useDisturb": float(floats.get("_UseDisturb", 0.0)),
                        "mainUseDisturb": float(floats.get("_MainTexUseDisturb", 1.0)),
                        "maskUseDisturb": float(floats.get("_MaskTexUseDisturb", 1.0)),
                        "disturbU": round(float(floats.get("_DisturbUIntensity1", floats.get("_DisturbScale", floats.get("_Disturb1Intensity", 0.0)))), 4),
                        "disturbV": round(float(floats.get("_DisturbVIntensity1", floats.get("_DisturbScale", floats.get("_Disturb1Intensity", 0.0)))), 4),
                        "disturbScale": round(float(floats.get("_DisturbScale", floats.get("_Disturb1Intensity", 0.12))), 4),
                        "dissolve": round(float(floats.get("_Dissolve", floats.get("_Clip", 0.0))), 4),
                        "useMainTexAsAlpha": round(float(floats.get("_UseMainTexAsAlpha", 1.0)), 4),
                        "useBlend": int(round(floats.get("_UseBlend", 0))),
                        "tintColorAlpha": round(float(floats.get("_TintColorAlpha", 1.0)), 4),
                        "lumaAlpha": 1 if ("_ALPHA_BY_LUMA" in (md.get("m_ValidKeywords") or []) or float(floats.get("_IsLumaAlpha", 0.0)) > 0.5) else 0,
                        "blendTint": rgba(cols.get("_BlendTint"), (1, 1, 1, 1)),
                        "mainColor": rgba(cols.get("_Color") or cols.get("_MainColor") or cols.get("_BaseColor") or cols.get("_TintColor"), (1, 1, 1, 1)),
                        "brightColor": rgba(cols.get("_BrightColor"), (1, 1, 1, 1)),
                        "uvSpeed": [round(float(main_spd.get("x", 0) or uv_spd.get("x", 0)), 3), round(float(main_spd.get("y", 0) or uv_spd.get("y", 0)), 3)],
                        "disturbSpeed": [round(float(dst_spd.get("x", 0.35)), 3), round(float(dst_spd.get("y", 0.12)), 3)],
                        "dissolveSpeed": [round(float(dis_spd.get("x", -0.2)), 3), round(float(dis_spd.get("y", 0.0)), 3)],
                        "tex": texs,
                        "uvXform": uv_xform,
                    }
            return None

        def walk_tf(tf_obj, parent_idx: int, rel_path: str = "", parent_active: bool = True):
            td = tf_obj.parse_as_dict()
            go_obj = deref(td.get("m_GameObject"), tf_obj.assets_file)
            go_d = go_obj.parse_as_dict() if go_obj else {}
            hier_active = parent_active and bool(go_d.get("m_IsActive", True))
            name = go_d.get("m_Name", "node")
            idx = len(nodes)
            tf_to_idx[(tf_obj.assets_file.name, tf_obj.path_id)] = idx
            cur_rel = f"{rel_path}/{name}" if rel_path else ("" if parent_idx < 0 else name)
            if cur_rel:
                crc_to_idx[zlib.crc32(cur_rel.encode("utf-8")) & 0xFFFFFFFF] = idx
            nodes.append({
                "name": name,
                "parent": parent_idx,
                "pos": [0.0, 0.0, 0.0] if parent_idx < 0 else vec3_unity_to_three(td.get("m_LocalPosition"), scale=False),
                "rot": [0.0, 0.0, 0.0, 1.0] if parent_idx < 0 else quat_unity_to_three(td.get("m_LocalRotation")),
                "scl": [1.0, 1.0, 1.0] if parent_idx < 0 else vec3_unity_to_three(td.get("m_LocalScale"), scale=True),
            })

            ps_obj = None
            psr_obj = None
            mr_obj = None
            mf_obj = None
            lr_obj = None
            for comp in go_d.get("m_Component", []):
                co = deref(comp.get("component"), go_obj.assets_file)
                if not co:
                    continue
                if co.type.name == "ParticleSystem":
                    ps_obj = co
                elif co.type.name == "ParticleSystemRenderer":
                    psr_obj = co
                elif co.type.name == "MeshRenderer":
                    mr_obj = co
                elif co.type.name == "MeshFilter":
                    mf_obj = co
                elif co.type.name == "LineRenderer":
                    lr_obj = co

            if ps_obj and psr_obj and hier_active:
                pd = ps_obj.parse_as_dict()
                rd = psr_obj.parse_as_dict()
                rmode = int(rd.get("m_RenderMode", 0))
                if rmode != 5 and rd.get("m_Enabled", True):  # ignore None & disabled renderers
                    mesh_file = None
                    if rmode == 4:
                        m_obj = deref(rd.get("m_Mesh"), psr_obj.assets_file)
                        if m_obj and m_obj.type.name == "Mesh":
                            mesh_file = save_mesh(m_obj)
                    mat_info = extract_material_info(rd.get("m_Materials", []), psr_obj.assets_file)

                    if mat_info and (rmode != 4 or mesh_file):
                        im = pd.get("InitialModule") or {}
                        em = pd.get("EmissionModule") or {}
                        sm = pd.get("ShapeModule") or {}
                        szm = pd.get("SizeModule") or {}
                        col_m = pd.get("ColorModule") or {}
                        rot_m = pd.get("RotationModule") or {}
                        uv_m = pd.get("UVModule") or {}
                        cd_m = pd.get("CustomDataModule") or {}

                        bursts = []
                        for b in em.get("m_Bursts") or []:
                            cnt = int(round((b.get("countCurve") or {}).get("scalar", 1)))
                            bursts.append([round(float(b.get("time", 0.0)), 4), max(1, cnt)])
                        rate = float((em.get("rateOverTime") or {}).get("scalar", 0.0)) if em.get("enabled", True) else 0.0

                        cd_clip = None
                        if cd_m.get("enabled"):
                            # Endfield commonly maps CustomData1.w (vector0_3) -> dissolve clip, .x/.y -> UV offset
                            v3 = extract_minmax_curve(cd_m.get("vector0_3"), 0.0)
                            if v3["mode"] == 1:
                                cd_clip = v3["samples"]

                        emitter = {
                            "nodeIdx": idx,
                            "name": name,
                            "renderMode": rmode,
                            "scalingMode": int(pd.get("scalingMode", 0)),
                            "maxParticles": int(im.get("maxNumParticles", 1000)),
                            "mesh": mesh_file,
                            "lengthScale": round(float(rd.get("m_LengthScale", 2.0)), 3),
                            "velocityScale": round(float(rd.get("m_VelocityScale", 0.0)), 3),
                            "duration": round(float(pd.get("lengthInSec", 1.0)), 4),
                            "looping": bool(pd.get("looping", False)),
                            "delay": round(float((pd.get("startDelay") or im.get("startDelay") or {}).get("scalar", 0.0)), 4),
                            "life": extract_minmax_curve(im.get("startLifetime"), 0.5),
                            "speed": extract_minmax_curve(im.get("startSpeed"), 0.0),
                            "size3D": bool(im.get("size3D", False)),
                            "sizeX": extract_minmax_curve(im.get("startSize"), 1.0),
                            "sizeY": extract_minmax_curve(im.get("startSizeY"), 1.0) if im.get("size3D") else None,
                            "sizeZ": extract_minmax_curve(im.get("startSizeZ"), 1.0) if im.get("size3D") else None,
                            "rot3D": bool(im.get("rotation3D", im.get("startRotation3D", False))),
                            "rotX": extract_minmax_curve(im.get("startRotationX"), 0.0),
                            "rotY": extract_minmax_curve(im.get("startRotationY"), 0.0),
                            "rotZ": extract_minmax_curve(im.get("startRotationZ") or im.get("startRotation"), 0.0),
                            "startColor": rgba((im.get("startColor") or {}).get("maxColor"), (1, 1, 1, 1)),
                            "rate": round(rate, 2),
                            "bursts": bursts,
                            "shape": {
                                "enabled": bool(sm.get("enabled", False)),
                                "type": int(sm.get("type", 4)),
                                "radius": round(float((sm.get("radius") or {}).get("value", 0.25)), 4),
                                "angle": round(float(sm.get("angle", 25.0)), 3),
                                "arc": round(float((sm.get("arc") or {}).get("value", 360.0)), 2),
                                "scale": vec3_unity_to_three(sm.get("m_Scale"), scale=True),
                            },
                            "sizeCurve": extract_minmax_curve(szm.get("curve"), 1.0) if szm.get("enabled") else None,
                            "colorOverLife": extract_gradient((col_m.get("gradient") or {}).get("maxGradient")) if col_m.get("enabled") else None,
                            "rotOverLife": round(float((rot_m.get("z") or rot_m.get("curve") or {}).get("scalar", 0.0)), 4) if rot_m.get("enabled") else 0.0,
                            "tiles": [int(uv_m.get("tilesX", 1)), int(uv_m.get("tilesY", 1))] if uv_m.get("enabled") else [1, 1],
                            "customDissolve": cd_clip,
                            "mat": mat_info,
                        }
                        emitters.append(emitter)
            elif mr_obj and mf_obj and hier_active:
                mfd = mf_obj.parse_as_dict()
                mrd = mr_obj.parse_as_dict()
                if mrd.get("m_Enabled", True):
                    m_obj = deref(mfd.get("m_Mesh"), mf_obj.assets_file)
                    mesh_file = save_mesh(m_obj) if (m_obj and m_obj.type.name == "Mesh") else None
                    mat_info = extract_material_info(mrd.get("m_Materials", []), mr_obj.assets_file)
                    if mesh_file and mat_info:
                        mr_life = 1.55 if "attack_" in stem.lower() else 3.2
                        emitters.append({
                            "nodeIdx": idx,
                            "name": name,
                            "renderMode": 4,
                            "scalingMode": 0,
                            "maxParticles": 1,
                            "isMeshRenderer": True,
                            "mesh": mesh_file,
                            "lengthScale": 1.0,
                            "velocityScale": 0.0,
                            "duration": mr_life + 0.2,
                            "looping": False,
                            "delay": 0.0,
                            "life": {"mode": 0, "v0": mr_life, "v1": mr_life},
                            "speed": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "size3D": False,
                            "sizeX": {"mode": 0, "v0": 1.0, "v1": 1.0},
                            "sizeY": None,
                            "sizeZ": None,
                            "rot3D": False,
                            "rotX": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "rotY": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "rotZ": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "startColor": [1.0, 1.0, 1.0, 1.0],
                            "rate": 0.0,
                            "bursts": [[0.0, 1]],
                            "shape": {"enabled": False, "type": 4, "radius": 0.0, "angle": 0.0, "arc": 360.0, "scale": [1.0, 1.0, 1.0]},
                            "sizeCurve": None,
                            "colorOverLife": None,
                            "rotOverLife": 0.0,
                            "tiles": [1, 1],
                            "customDissolve": [0.0, 0.0, 0.0, 0.0, 0.05, 0.15, 0.4, 0.75, 1.0],
                            "mat": mat_info,
                        })
            elif lr_obj and hier_active:
                lrd = lr_obj.parse_as_dict()
                if lrd.get("m_Enabled", True):
                    mat_info = extract_material_info(lrd.get("m_Materials", []), lr_obj.assets_file)
                    if mat_info:
                        half_w = max(0.08, float((lrd.get("m_Parameters") or {}).get("widthMultiplier", 0.4)) * 0.5)
                        # Build a forward Z quad ribbon spanning player (0, 0.9, 0.25) -> phantom (0, 0.9, 1.85)
                        l_key = f"line_{stem}_{name}_{half_w:.3f}_185"
                        if l_key not in mesh_saved:
                            p_arr = [
                                -half_w, 0.92, 0.25,
                                half_w, 0.92, 0.25,
                                -half_w, 0.92, 1.85,
                                half_w, 0.92, 1.85,
                                0.0, 0.92 - half_w, 0.25,
                                0.0, 0.92 + half_w, 0.25,
                                0.0, 0.92 - half_w, 1.85,
                                0.0, 0.92 + half_w, 1.85,
                            ]
                            u_arr = [0.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0] * 2
                            i_arr = [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]
                            l_fname = f"line_{safe_slug(name)[:28]}_{hashlib.md5(l_key.encode()).hexdigest()[:8]}.json"
                            (mesh_dir / l_fname).write_text(json.dumps({"p": p_arr, "u": u_arr, "i": i_arr}, separators=(",", ":")), encoding="utf-8")
                            mesh_saved[l_key] = l_fname
                        lr_life = 0.85 if "hit" in stem.lower() else 2.15
                        emitters.append({
                            "nodeIdx": idx,
                            "name": name,
                            "renderMode": 4,
                            "scalingMode": 0,
                            "maxParticles": 1,
                            "isMeshRenderer": True,
                            "mesh": mesh_saved[l_key],
                            "lengthScale": 1.0,
                            "velocityScale": 0.0,
                            "duration": lr_life + 0.15,
                            "looping": False,
                            "delay": 0.0,
                            "life": {"mode": 0, "v0": lr_life, "v1": lr_life},
                            "speed": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "size3D": False,
                            "sizeX": {"mode": 0, "v0": 1.0, "v1": 1.0},
                            "sizeY": None,
                            "sizeZ": None,
                            "rot3D": False,
                            "rotX": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "rotY": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "rotZ": {"mode": 0, "v0": 0.0, "v1": 0.0},
                            "startColor": [1.0, 1.0, 1.0, 1.0],
                            "rate": 0.0,
                            "bursts": [[0.0, 1]],
                            "shape": {"enabled": False, "type": 4, "radius": 0.0, "angle": 0.0, "arc": 360.0, "scale": [1.0, 1.0, 1.0]},
                            "sizeCurve": None,
                            "colorOverLife": None,
                            "rotOverLife": 0.0,
                            "tiles": [1, 1],
                            "customDissolve": [0.0, 0.0, 0.0, 0.0, 0.1, 0.35, 0.65, 0.9, 1.0],
                            "mat": mat_info,
                        })

            for cp in td.get("m_Children") or []:
                c_tf = deref(cp, tf_obj.assets_file)
                if c_tf:
                    walk_tf(c_tf, idx, cur_rel, hier_active)

        walk_tf(root_tf, -1)

        # Decode Transform animation clip (m_StreamedClip), preferring _start/_loop over _end
        prefab_anim = None
        clip_objs = [o for o in env.objects if o.type.name == "AnimationClip"]
        clip_objs.sort(key=lambda o: (1 if "_end" in (o.peek_name() or "").lower() else (0 if "_start" in (o.peek_name() or "").lower() else 0.5)))
        for o in clip_objs:
            ct = o.read_typetree()
            mus = ct.get("m_MuscleClip") or {}
            dur = float(mus.get("m_StopTime") or 0.0)
            cl = (mus.get("m_Clip") or {}).get("data") or {}
            sc = cl.get("m_StreamedClip") or {}
            sc_count = int(sc.get("curveCount") or 0)
            sc_data = sc.get("data") or []
            cc_data = (cl.get("m_ConstantClip") or {}).get("data") or []
            gb = (ct.get("m_ClipBindingConstant") or {}).get("genericBindings") or []
            if dur <= 0.0 or sc_count <= 0 or not sc_data or (cl.get("m_DenseClip") or {}).get("m_CurveCount"):
                continue
            raw_sc = struct.pack("<" + "I" * len(sc_data), *sc_data)
            keys = [[] for _ in range(sc_count)]
            pos = 0
            while pos < len(raw_sc):
                kt, klen = struct.unpack_from("<fi", raw_sc, pos)
                pos += 8
                for _ in range(klen):
                    ci, c0, c1, c2, c3 = struct.unpack_from("<i4f", raw_sc, pos)
                    pos += 20
                    if 0 <= ci < sc_count and kt > -1e30 and math.isfinite(kt):
                        keys[ci].append((float(kt), (c0, c1, c2, c3)))

            def eval_sc(ci, t_val):
                if ci >= sc_count:
                    ci_c = ci - sc_count
                    return float(cc_data[ci_c]) if ci_c < len(cc_data) else 0.0
                smp = keys[ci]
                if not smp:
                    return 0.0
                if t_val <= smp[0][0]:
                    return smp[0][1][3]
                if t_val >= smp[-1][0]:
                    return smp[-1][1][3]
                lo = 0
                for ii in range(len(smp) - 1):
                    if smp[ii][0] <= t_val < smp[ii + 1][0]:
                        lo = ii
                        break
                t0, (c0, c1, c2, c3) = smp[lo]
                dt = max(0.0, t_val - t0)
                return ((c0 * dt + c1) * dt + c2) * dt + c3

            n_samp = max(2, min(48, int(round(dur * 20.0)) + 1))
            t_grid = [round(min(dur, ii * dur / (n_samp - 1)), 4) for ii in range(n_samp)]
            tracks = {}
            cur_ci = 0
            for b in gb:
                tid = int(b.get("typeID") or 0)
                attr = int(b.get("attribute") or 0)
                dim = 4 if (tid == 4 and attr == 2) else (3 if tid == 4 and attr in (1, 3, 4) else 1)
                nidx = crc_to_idx.get(int(b.get("path") or 0))
                cis = list(range(cur_ci, cur_ci + dim))
                cur_ci += dim
                if tid != 4 or nidx is None or attr not in (1, 2, 3, 4):
                    continue
                tk = tracks.setdefault(str(nidx), {})
                if attr == 1:
                    tk["pos"] = [[round(-eval_sc(cis[0], tt), 4), round(eval_sc(cis[1], tt), 4), round(eval_sc(cis[2], tt), 4)] for tt in t_grid]
                elif attr == 3:
                    tk["scl"] = [[round(eval_sc(cis[0], tt), 4), round(eval_sc(cis[1], tt), 4), round(eval_sc(cis[2], tt), 4)] for tt in t_grid]
                elif attr == 4:
                    tk["euler"] = [[round(eval_sc(cis[0], tt), 3), round(-eval_sc(cis[1], tt), 3), round(-eval_sc(cis[2], tt), 3)] for tt in t_grid]
                elif attr == 2:
                    tk["rot"] = [[round(eval_sc(cis[0], tt), 5), round(-eval_sc(cis[1], tt), 5), round(-eval_sc(cis[2], tt), 5), round(eval_sc(cis[3], tt), 5)] for tt in t_grid]
            if tracks:
                prefab_anim = {"dur": round(dur, 4), "t": t_grid, "tracks": tracks}
                break

        prefab_entry = {
            "name": stem,
            "nodes": nodes,
            "emitters": emitters,
        }
        if prefab_anim:
            prefab_entry["anim"] = prefab_anim
        prefabs_out[stem.lower()] = prefab_entry
        print(f"Exported VFX {stem}: nodes={len(nodes)} emitters={len(emitters)} animTracks={len(prefab_anim['tracks']) if prefab_anim else 0}")

    return prefabs_out, tex_meta, tex_saved, mesh_saved


def main() -> int:
    game = game_files.Game(GAME_DIR)
    manifest = game.manifest()
    prefabs_out, tex_meta, tex_saved, mesh_saved = export_vfx_prefabs(game, manifest, OUT_DIR, TARGET_PREFABS)
    engine_spec = extract_engine_spec(game, manifest)
    pack = {
        "version": 2,
        "character": "chr_0036_jsspsi",
        "engine": engine_spec,
        "texMeta": tex_meta,
        "prefabs": prefabs_out,
    }
    (OUT_DIR / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"\nDONE! Saved pack.json ({len(prefabs_out)} prefabs, {len(tex_saved)} textures, {len(mesh_saved)} meshes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
