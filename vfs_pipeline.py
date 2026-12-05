"""1-to-1 Endfield VFS Catalog Scanner & On-Demand Operator Extractor.

Reads Endfield VFS game data strictly READ-ONLY via path in:
  D:\\Mywork\\终末地特效解包\\配置.json
All outputs live strictly inside D:\\Mywork\\study-pcg\\jsspsi-studio\\cache\\.
Run via:
  D:\\Mywork\\终末地特效解包\\.venv\\Scripts\\python.exe -B vfs_pipeline.py <cmd> ...
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import sys
from pathlib import Path

STUDIO_DIR = Path(__file__).resolve().parent
VFS_TOOLS_DIR = Path(r"D:\Mywork\终末地特效解包")
VFS_CONFIG_PATH = VFS_TOOLS_DIR / "配置.json"
CACHE_ROOT = STUDIO_DIR / "cache"
CATALOG_CACHE_PATH = CACHE_ROOT / "operators_catalog.json"
WARFARIN_CATALOG_PATH = CACHE_ROOT / "catalog.json"
OPERATORS_CACHE_DIR = CACHE_ROOT / "operators"
PORTRAITS_CACHE_DIR = CACHE_ROOT / "portraits"
WARFARIN_CDN_ROOT = "https://assets.warfarin.wiki/studio/c0727135872664fd4c33eabd73c925dd"

CATEGORY_META = [
    {"id": "operator", "labelZh": "干员", "labelEn": "Operators"},
    {"id": "npc", "labelZh": "主要NPC", "labelEn": "Major NPCs"},
    {"id": "minor", "labelZh": "次要NPC", "labelEn": "Minor NPCs"},
    {"id": "generic", "labelZh": "通用NPC", "labelEn": "Generic NPCs"},
    {"id": "weapon", "labelZh": "武器", "labelEn": "Weapons"},
    {"id": "prop", "labelZh": "道具", "labelEn": "Props"},
    {"id": "enemy", "labelZh": "敌人", "labelEn": "Enemies"},
    {"id": "facility", "labelZh": "设备", "labelEn": "Facilities"},
    {"id": "wildlife", "labelZh": "野外生物", "labelEn": "Wildlife"},
]

if str(VFS_TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(VFS_TOOLS_DIR))
if str(STUDIO_DIR) not in sys.path:
    sys.path.insert(0, str(STUDIO_DIR))

import UnityPy  # noqa: E402
from UnityPy.classes.PPtr import PPtr  # noqa: E402
from game_files import Game  # noqa: E402
from export_native_uimodel import load_bundle, load_with_deps, unpack_unity_mesh  # noqa: E402
from export_operators import infer_shader_type  # noqa: E402

ELEMENT_ZH = {
    "Physical": "物理",
    "Fire": "灼热",
    "Cryst": "寒冷",
    "Pulse": "电磁",
    "Natural": "自然",
    "Ether": "以太",
}
BODYTYPE_FALLBACK = {
    "chr_0002_endminm": "boy",
    "chr_0006_wolfgd": "male",
    "chr_0015_lifeng": "boy",
    "chr_0018_dapan": "panda",
    "chr_0020_meurs": "boy",
    "chr_0023_antal": "boy",
    "chr_0024_deepfin": "male",
    "chr_0029_pograni": "male",
    "chr_0016_laevat": "lady",
    "chr_0009_azrila": "lady",
    "chr_0014_aurora": "lady",
    "chr_0030_zhuangfy": "lady",
    "chr_0031_mifu": "lady",
    "chr_0034_typhoea": "loli",
    "chr_0037_minghe": "tallmale",
}
FALLBACK_NAMES = {
    "chr_0002_endminm": ("管理员（男）", "Endministrator (M)", "Physical", "Sword", 6, 2),
    "chr_0039_mimino": ("弥弥诺", "Mimino", "Natural", "Sword", 5, 99),
}
WEAPON_ZH = {
    "Sword": "单手剑",
    "Claymores": "重剑",
    "Lance": "长柄武器",
    "Pistol": "手铳",
    "Wand": "施术单元",
    "Funnel": "施术单元",
    "None": "武器",
}


def resolve_game_root() -> Path:
    env_dir = os.environ.get("ENDFIELD_GAME_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    if VFS_CONFIG_PATH.is_file():
        cfg = json.loads(VFS_CONFIG_PATH.read_text(encoding="utf-8"))
        if cfg.get("game"):
            return Path(cfg["game"]).resolve()
    raise FileNotFoundError(f"Endfield game path not configured ({VFS_CONFIG_PATH})")


def _load_i18n_table(raw: bytes) -> dict[int, str]:
    h0, schema_sz, str_sz, _ = struct.unpack_from("<4I", raw, 0)
    data_off = h0 + schema_sz
    pool_end = data_off + str_sz
    min_node = len(raw)
    pos = pool_end
    for _ in range(min(4096, max(0, (len(raw) - pool_end) // 8))):
        head, cnt = struct.unpack_from("<II", raw, pos)
        if pool_end <= head < min_node and cnt > 0:
            min_node = head
        pos += 8
    out: dict[int, str] = {}
    for p in range(pool_end, min_node, 8):
        head, cnt = struct.unpack_from("<II", raw, p)
        if head >= min_node and 0 < cnt < 64:
            cur = head
            for _ in range(cnt):
                if cur + 16 > len(raw):
                    break
                _nxt, key, str_off = struct.unpack_from("<IQI", raw, cur)
                if data_off <= str_off < pool_end:
                    end = raw.find(b"\x00", str_off)
                    if end != -1 and end <= pool_end:
                        out[key] = raw[str_off:end].decode("utf-8", errors="replace")
                cur += 16
    return out


def _parse_character_table(rec, cn_map: dict[int, str]) -> dict[str, dict]:
    ct = rec["data/tablecfg/charactertable.bytes"].read()
    h0, schema_sz, str_sz = struct.unpack_from("<3I", ct, 0)
    pool_start = h0 + schema_sz
    data_start = pool_start + str_sz

    def cstr(off: int) -> str:
        if off < pool_start or off >= data_start:
            return ""
        end = ct.find(b"\x00", off)
        return ct[off:end].decode("utf-8", errors="replace") if end != -1 else ""

    rows: dict[str, dict] = {}
    valid_elems = ("Physical", "Fire", "Cryst", "Pulse", "Natural", "Ether")
    # Find each CharacterData row cleanly using lookaround so consecutive NUL-separated strings are all matched
    for m in re.finditer(rb"(?<=\x00)(chr_\d{4}_[a-z0-9_]+)(?=\x00)", ct[pool_start:data_start]):
        cid = m.group(1).decode("ascii")
        ao = pool_start + m.start()
        pat = struct.pack("<I", ao)
        pos = data_start
        while True:
            i = ct.find(pat, pos)
            if i == -1 or i + 76 > len(ct):
                break
            if i % 4 == 0:
                elem = cstr(struct.unpack_from("<I", ct, i + 12)[0])
                if elem in valid_elems:
                    wpn_id = cstr(struct.unpack_from("<I", ct, i + 20)[0])
                    dept = cstr(struct.unpack_from("<I", ct, i + 24)[0])
                    eng = cstr(struct.unpack_from("<I", ct, i + 32)[0])
                    ptr40 = struct.unpack_from("<I", ct, i + 40)[0]
                    rarity = int(struct.unpack_from("<I", ct, i + 60)[0])
                    sort_order = int(struct.unpack_from("<I", ct, i + 72)[0])
                    zh = ""
                    if data_start <= ptr40 <= len(ct) - 8:
                        key = struct.unpack_from("<Q", ct, ptr40)[0]
                        zh = cn_map.get(key, "")
                    wpn_kind = "Sword"
                    if "claym" in wpn_id:
                        wpn_kind = "Claymores"
                    elif "lance" in wpn_id:
                        wpn_kind = "Lance"
                    elif "pistol" in wpn_id:
                        wpn_kind = "Pistol"
                    elif "funnel" in wpn_id or "wand" in wpn_id:
                        wpn_kind = "Wand"
                    if cid == "chr_0003_endminf":
                        zh = "管理员（女）"
                        eng = "Endministrator (F)"
                    rows[cid] = {
                        "nameZh": zh or eng or cid,
                        "nameEn": eng or zh or cid,
                        "element": elem,
                        "weapon": wpn_kind,
                        "department": dept,
                        "rarity": rarity if 1 <= rarity <= 6 else 5,
                        "sortOrder": sort_order,
                    }
                    break
            pos = i + 4
    return rows


def _decode_table_names(
    raw: bytes,
    id_pattern: bytes,
    cn_map: dict[int, str],
    en_map: dict[int, str],
    candidate_offsets: tuple[int, ...],
) -> dict[str, tuple[str, str]]:
    """Generic Beyond TableCfg row name decoder using a single linear uint32 pointer index."""
    h0, schema_sz, str_sz = struct.unpack_from("<3I", raw, 0)
    ps, ds = h0 + schema_sz, h0 + schema_sz + str_sz
    end = len(raw)
    align_ds = ds + ((4 - (ds % 4)) % 4)
    ptr_locs: dict[int, list[int]] = {}
    for off in range(align_ds, end - 3, 4):
        val = struct.unpack_from("<I", raw, off)[0]
        if ps <= val < ds:
            ptr_locs.setdefault(val, []).append(off)
    out: dict[str, tuple[str, str]] = {}
    for m in re.finditer(id_pattern, raw[ps:ds]):
        sid = m.group(1).decode("ascii", errors="ignore")
        if not sid or sid in out:
            continue
        for i in ptr_locs.get(ps + m.start(), ()):
            matched = False
            for rel in candidate_offsets:
                off = i + rel
                if off < ds or off + 4 > end:
                    continue
                v = struct.unpack_from("<I", raw, off)[0]
                if ds <= v <= end - 8:
                    k = struct.unpack_from("<Q", raw, v)[0]
                    if k in cn_map:
                        out[sid] = (cn_map[k], en_map.get(k, cn_map[k]))
                        matched = True
                        break
                if off + 8 <= end:
                    kd = struct.unpack_from("<Q", raw, off)[0]
                    if kd in cn_map:
                        out[sid] = (cn_map[kd], en_map.get(kd, cn_map[kd]))
                        matched = True
                        break
            if matched:
                break
    return out


def _classify_anim_section(clip_name: str) -> tuple[str, str]:
    """Map native Endfield .anim/.fbx stem into Warfarin's drawer taxonomy."""
    low = clip_name.lower()
    if low.startswith(("dlgtl_", "facialmorph_", "a_facialmorph_")) or "_dlg_" in low or "_dialog_" in low:
        return "dialog", "cutscene"
    if any(k in low for k in ("_ui_", "overview", "gacha", "uiteam", "standby", "showcase", "upgrade", "potential", "ability", "relax_sp")):
        group = "menu"
        if "overview" in low:
            sub = "overview"
        elif "weapon" in low:
            sub = "weapon"
        elif "equip" in low or "gear" in low:
            sub = "equipment"
        elif "skill" in low or "talent" in low:
            sub = "skills"
        elif "upgrade" in low or "break" in low:
            sub = "upgrade"
        elif "team" in low:
            sub = "team"
        else:
            sub = "preview"
        return group, sub
    if any(k in low for k in ("battle", "attack", "skill", "combo", "ult", "dodge", "dash", "hit", "stun", "dead", "defeat", "launch", "draw")):
        return "battle", "combat"
    if any(k in low for k in ("_interact_", "pose", "interact", "gift", "call", "touch", "pick", "shock", "cheer", "wave", "montage", "show", "playcard")):
        return "poses", "pose"
    if any(k in low for k in ("idle", "relax", "walk", "run", "sprint", "jump", "sit", "turn", "land", "climb", "swim", "move")):
        return "movement", "locomotion"
    if any(k in low for k in ("working", "damaged", "produce")):
        return "states", "facility"
    return "poses", "general"


def _humanize_slug(raw_id: str) -> str:
    s = re.sub(r"^(chr_\d+_|eny_\d+_|wpn_[a-z]+_|att_widget_|p_npc_|p_fxbat_|p_item_|p_prop_|p_fac_|int_fac_|weapon_|npc_obj_)", "", raw_id)
    s = re.sub(r"(_uimodel|_postmodel|_variant|_static|\+1_\d+_\d+)$", "", s)
    return s.replace("_", " ").strip().title() or raw_id


def _load_combat_and_3c_lookup() -> tuple[list[dict], dict[str, list[dict]]]:
    """Load local 3C locomotion clips and per-operator exported combat motion catalogs."""
    clips_3c: list[dict] = []
    c3_path = STUDIO_DIR / "assets" / "motions_3c" / "catalog_3c.json"
    if c3_path.is_file():
        try:
            for row in json.loads(c3_path.read_text(encoding="utf-8")):
                clips_3c.append({
                    "motionId": row["id"],
                    "name": row.get("name", row["id"]),
                    "action": row.get("title", row["id"]),
                    "duration": float(row.get("duration") or 0.0),
                    "category": row.get("category", "movement"),
                })
        except Exception:
            pass

    combat_by_cid: dict[str, list[dict]] = {}
    combat_root = STUDIO_DIR / "assets" / "combat"
    if combat_root.is_dir():
        for op_dir in sorted(combat_root.iterdir()):
            cat_p = op_dir / "motions" / "catalog.json"
            if not cat_p.is_file():
                continue
            try:
                rows = json.loads(cat_p.read_text(encoding="utf-8"))
                combat_by_cid[op_dir.name] = [
                    {
                        "motionId": row["id"],
                        "name": row.get("name", row["id"]),
                        "action": row.get("title", row["id"]),
                        "duration": float(row.get("duration") or 0.0),
                        "category": row.get("category", "battle"),
                    }
                    for row in rows
                ]
            except Exception:
                pass
    return clips_3c, combat_by_cid


SI_MOTIONS_CATALOG_PATH = Path(r"D:\Mywork\si-blender\si-studio\assets\motions\catalog.json")


def _load_bundled_motion_lookup() -> tuple[dict[str, dict], list[dict]]:
    """Map bundled playable motion native names & IDs from si-studio/assets/motions/catalog.json."""
    if not SI_MOTIONS_CATALOG_PATH.is_file():
        return {}, []
    try:
        rows = json.loads(SI_MOTIONS_CATALOG_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}, []
    out: dict[str, dict] = {}
    playable_rows: list[dict] = []
    for row in rows:
        role = str(row.get("role", ""))
        if role in ("source_auxiliary", "layer_reference"):
            continue
        native = str(row.get("native_name") or row.get("name") or "")
        low = native.lower()
        if not low:
            continue
        rec = {
            "motionId": row.get("id", ""),
            "name": native,
            "action": row.get("action") or "",
            "duration": float(row.get("duration") or 0.0),
            "library": str(row.get("library") or ""),
            "role": role,
        }
        out[low] = rec
        playable_rows.append(rec)
    return out, playable_rows


def _scan_full_catalog(game: Game, manifest, rec) -> dict:
    """Build 1-to-1 Warfarin-aligned 9-category catalog & per-model nested tree without extracting heavy binaries."""
    cn_map = _load_i18n_table(rec["data/tablecfg/i18ntexttable_cn.bytes"].read())
    en_map = (
        _load_i18n_table(rec["data/tablecfg/i18ntexttable_en.bytes"].read())
        if "data/tablecfg/i18ntexttable_en.bytes" in rec
        else {}
    )
    char_rows = _parse_character_table(rec, cn_map)
    item_names = _decode_table_names(
        rec["data/tablecfg/itemtable.bytes"].read(),
        rb"(?<=\x00)((?:wpn|item)_[a-z0-9_]+)(?=\x00)",
        cn_map,
        en_map,
        (20, 16, 24),
    )
    enemy_names = _decode_table_names(
        rec["data/tablecfg/enemytemplatedisplayinfotable.bytes"].read(),
        rb"(?<=\x00)(eny_\d{4}_[a-z0-9_]+)(?=\x00)",
        cn_map,
        en_map,
        (-12, -16, -20),
    )
    npc_names = _decode_table_names(
        rec["data/tablecfg/npctable.bytes"].read(),
        rb"(?<=\x00)(npc_[a-z0-9_]+)(?=\x00)",
        cn_map,
        en_map,
        (-8, -12, -4),
    )
    fac_names = _decode_table_names(
        rec["data/tablecfg/factorybuildingtable.bytes"].read(),
        rb"(?<=\x00)([a-z][a-z0-9_]+_\d+)(?=\x00)",
        cn_map,
        en_map,
        (24, 20, -24),
    )

    # Also collect default weapon id per chr_* from charactertable
    ct = rec["data/tablecfg/charactertable.bytes"].read()
    ct_h0, ct_ssz, ct_psz = struct.unpack_from("<3I", ct, 0)
    ct_ps, ct_ds = ct_h0 + ct_ssz, ct_h0 + ct_ssz + ct_psz
    char_wpn: dict[str, str] = {}
    for m in re.finditer(rb"(?<=\x00)(chr_\d{4}_[a-z0-9_]+)(?=\x00)", ct[ct_ps:ct_ds]):
        cid = m.group(1).decode("ascii")
        pat = struct.pack("<I", ct_ps + m.start())
        pos = ct_ds
        while True:
            i = ct.find(pat, pos)
            if i == -1 or i + 28 > len(ct):
                break
            if i % 4 == 0:
                w_off = struct.unpack_from("<I", ct, i + 20)[0]
                if ct_ps <= w_off < ct_ds:
                    we = ct.find(b"\x00", w_off)
                    w_id = ct[w_off:we].decode("ascii", errors="ignore") if we != -1 else ""
                    if w_id.startswith("wpn_"):
                        char_wpn[cid] = w_id
                        break
            pos = i + 4

    bundled_motions, bundled_rows = _load_bundled_motion_lookup()
    clips_3c, combat_by_cid = _load_combat_and_3c_lookup()

    env_npc_ids: list[str] = []
    if "data/tablecfg/gameplayandenvironmentalnpc.bytes" in rec:
        env_raw = rec["data/tablecfg/gameplayandenvironmentalnpc.bytes"].read()
        eh0, essz, epsz = struct.unpack_from("<3I", env_raw, 0)
        for s in env_raw[eh0 + essz : eh0 + essz + epsz].split(b"\x00"):
            st = s.decode("ascii", errors="ignore")
            if st.startswith("npc_obj_"):
                env_npc_ids.append(st)

    # Single fast scan over manifest (373k assets) for all 9 categories & per-character sub-assets
    ui_models: dict[str, tuple[str, int]] = {}
    post_npcs: dict[str, tuple[str, int]] = {}
    tracks: dict[str, tuple[str, int]] = {}
    portraits: dict[str, tuple[str, int]] = {}
    anims_by_slug: dict[str, list[str]] = {}
    actor_bt_by_slug: dict[str, str] = {}
    potential_by_slug: dict[str, list[str]] = {}
    props_by_slug: dict[str, list[str]] = {}
    weapons_by_slug: dict[str, list[str]] = {}
    ability_by_eny: dict[str, list[str]] = {}

    raw_npcs: dict[str, tuple[str, int]] = {}
    raw_weapons: dict[str, tuple[str, int]] = {}
    raw_props: dict[str, tuple[str, int]] = {}
    raw_enemies: dict[str, tuple[str, int]] = {}
    raw_facilities: dict[str, tuple[str, int]] = {}
    raw_wildlife: dict[str, tuple[str, int]] = {}

    for asset in manifest.scan():
        p = asset.path.lower()
        bid = int(asset.bundle)
        stem = Path(p).stem

        if "/arts/entity/actor/" in p:
            parts = p.split("/")
            if len(parts) >= 7 and parts[6] != "common":
                actor_bt_by_slug.setdefault(parts[6], parts[5])
            if len(parts) >= 8 and "/animations/" in p and (p.endswith(".anim") or p.endswith(".fbx") or ".fbx##" in p):
                slug = parts[6]
                anims_by_slug.setdefault(slug, []).append(asset.path)
                continue

        if p.endswith(".anim") or (("/animations/" in p) and (p.endswith(".fbx") or ".fbx##" in p)):
            parts = p.split("/")
            if "/arts/entity/monster/" in p and len(parts) >= 7:
                slug = parts[6] if parts[5] == "animations" else parts[5]
                anims_by_slug.setdefault(f"eny:{slug}", []).append(asset.path)
            elif "npc_chr_" in stem:
                for tok in stem.split("_"):
                    if tok in ("jsspsi", "pelica", "laevat", "yvonne", "ardelia", "lastrite", "chen", "endminf", "endminm", "tangtang"):
                        anims_by_slug.setdefault(tok, []).append(asset.path)
                        break
            continue

        if "toppotential" in p and (p.endswith(".prefab") or p.endswith(".mat")):
            m_pot = re.search(r"(?:^p_fxbat_|^p_|^m_fx_actor_|^m_fx_)([a-z0-9]+)_toppotential", stem)
            if m_pot:
                potential_by_slug.setdefault(m_pot.group(1), []).append(asset.path)

        if p.startswith("assets/beyond/dynamicassets/gamedata/abilityentity/") and p.endswith(".asset"):
            m_ea = re.search(r"eny_\d{4}_[a-z0-9]+", stem)
            if m_ea:
                ability_by_eny.setdefault(m_ea.group(0), []).append(asset.path)

        if "/characterportrait/chr_" in p and p.endswith(".png"):
            portraits[stem] = (asset.path, bid)
            continue

        if not p.endswith(".prefab"):
            continue
        if any(skip_dir in p for skip_dir in ("/cutscene", "/levelseq", "/dialog/", "/gameplay/ui/", "/cameramodes/", "/effects/")):
            continue

        if "/uimodels/chr_" in p and stem.endswith("_uimodel"):
            cid = stem.replace("_uimodel", "")
            ui_models[cid] = (asset.path, bid)
        elif "/actors/postmodels/npc/" in p and stem.endswith("_postmodel"):
            post_npcs[stem.replace("_postmodel", "")] = (asset.path, bid)
        elif "/cameratracks/track_chr_" in p:
            tracks[stem.replace("track_", "")] = (asset.path, bid)

        if "/prefabs/weapons/" in p and (stem.startswith("wpn_") or stem.startswith("weapon_")):
            if not stem.endswith("_refined"):
                raw_weapons[stem] = (asset.path, bid)
            m_ws = re.match(r"weapon_([a-z0-9]+)_", stem)
            if m_ws:
                weapons_by_slug.setdefault(m_ws.group(1), []).append(stem)
        elif "/uimodels/eny_" in p and stem.endswith("_uimodel"):
            eid = stem.replace("_uimodel", "")
            raw_enemies[eid] = (asset.path, bid)
        elif p.startswith("assets/beyond/dynamicassets/gameplay/actors/") and stem.startswith("eny_") and stem.endswith("_postmodel"):
            eid = stem.replace("_postmodel", "")
            raw_enemies.setdefault(eid, (asset.path, bid))
        elif "/npc/accessory/" in p or "/npc/prop/" in p or "/attachment/" in p or "/npcattachment/" in p or p.startswith("assets/beyond/arts/entity/item/"):
            raw_props[stem] = (asset.path, bid)
            for op_m in re.finditer(r"att_widget_([a-z0-9]+)|item_(?:cine|widget)_([a-z0-9]+)", stem):
                slug = op_m.group(1) or op_m.group(2)
                if slug:
                    props_by_slug.setdefault(slug, []).append(stem)
        elif p.startswith("assets/beyond/dynamicassets/gameplay/npc/"):
            if "/rigidbody/" in p or "slugball" in stem:
                raw_wildlife[stem] = (asset.path, bid)
            else:
                raw_npcs[stem] = (asset.path, bid)
        elif stem.startswith("int_fac_") and stem.endswith("_postmodel"):
            fid = stem.removeprefix("int_fac_").removesuffix("_postmodel")
            raw_facilities[fid] = (asset.path, bid)
        elif "/gameplay/factory/" in p or ("/prefabs/" in p and stem.startswith(("fac_", "p_fac_"))):
            if not any(skip in stem for skip in ("indicator", "mark", "decal", "boundary", "grid_cell", "template", "buildingname", "buildingsocial")):
                raw_facilities[stem] = (asset.path, bid)
        elif "/pedestrain/" not in p and any(w in stem for w in ("broomchck", "livstock", "slughs")):
            raw_wildlife[stem] = (asset.path, bid)

    shown: dict[str, list[str]] = {c["id"]: [] for c in CATEGORY_META}
    models: dict[str, dict] = {}

    def build_anim_tree(slug: str, raw_clips: list[str], kind: str, body_type: str = "girl", cid: str = "") -> dict:
        buckets: dict[str, list[dict]] = {
            "menu": [],
            "movement": [],
            "poses": [],
            "battle": [],
            "states": [],
            "skills": [],
            "dialog": [],
        }
        all_items: list[dict] = []
        seen_names: set[str] = set()
        combat_rows = combat_by_cid.get(cid, []) if cid else []
        combat_by_name = {r["name"].lower(): r for r in combat_rows}

        def push_clip(cname: str, apath: str, playable: dict | None, force_group: str | None = None) -> None:
            low = cname.lower()
            if low in seen_names:
                return
            seen_names.add(low)
            grp, sub = _classify_anim_section(cname)
            if force_group:
                grp = force_group
            item = {
                "name": cname,
                "group": grp,
                "subgroup": sub,
                "path": apath,
                "playableMotionId": playable["motionId"] if playable else None,
                "duration": playable["duration"] if playable else None,
                "actionZh": playable["action"] if playable else None,
            }
            if kind == "facility" and grp == "states":
                buckets["states"].append(item)
            elif kind == "enemy":
                buckets["skills" if grp == "battle" else grp].append(item)
            else:
                buckets.setdefault(grp, []).append(item)
            all_items.append(item)

        if kind == "operator":
            cat_map = {"featured_menu": "menu", "combat": "battle", "battle": "battle", "movement": "movement", "interact": "poses", "dialog": "dialog"}
            for rec_c in combat_rows:
                push_clip(rec_c["name"], f"combat://{cid}/motions/{rec_c['motionId']}", rec_c, force_group=cat_map.get(rec_c.get("category", ""), None))
            for rec_3c in clips_3c:
                push_clip(rec_3c["name"], f"bundled://motions_3c/{rec_3c['motionId']}", rec_3c, force_group=cat_map.get(rec_3c.get("category", ""), None))

            bt_prefix = f"a_actor_{body_type.lower()}_"
            # Priority 1: character-specific & bodyType-matched playable clips from si-studio catalog (NEVER si_* for non-jsspsi)
            for rec_m in bundled_rows:
                mname = rec_m["name"]
                mlow = mname.lower()
                if rec_m["library"] == "si" and slug == "jsspsi":
                    push_clip(mname, f"bundled://motions/{rec_m['motionId']}", rec_m)
                elif rec_m["library"] == "common" and mlow.startswith(bt_prefix):
                    push_clip(mname, f"bundled://motions/{rec_m['motionId']}", rec_m)

        for apath in sorted(raw_clips):
            cname = apath.split("##", 1)[1] if "##" in apath else Path(apath).stem
            bm = combat_by_name.get(cname.lower())
            if bm is None:
                cand = bundled_motions.get(cname.lower())
                if cand and (cand.get("library") != "si" or slug == "jsspsi"):
                    bm = cand
            push_clip(cname, apath, bm)

        return {
            "totalCount": len(all_items),
            "counts": {k: len(v) for k, v in buckets.items() if v},
            "featured": {k: v[:24] for k, v in buckets.items() if v and k != "dialog"},
            "all": [it for it in all_items if it["group"] != "dialog"][:90] + [it for it in all_items if it["group"] == "dialog"][:30],
        }

    # 1. Operators (37)
    op_list: list[dict] = []
    priority = {
        "chr_0036_jsspsi": -100,
        "chr_0002_endminm": -90,
        "chr_0003_endminf": -85,
        "chr_0004_pelica": -80,
        "chr_0016_laevat": -70,
        "chr_0017_yvonne": -60,
        "chr_0026_lastrite": -50,
    }
    for cid in sorted(ui_models):
        prefab_path, prefab_bid = ui_models[cid]
        slug = cid.split("_")[-1]
        t_key = cid if cid in tracks else ("chr_0003_endmin" if cid == "chr_0003_endminf" else "")
        track_path, track_bid = tracks.get(t_key, ("", -1))
        port_path, port_bid = portraits.get(cid, ("", -1))
        row = char_rows.get(cid)
        if row:
            name_zh, name_en, element, weapon, rarity, sort_order = (
                row["nameZh"], row["nameEn"], row["element"], row["weapon"], row["rarity"], row["sortOrder"]
            )
        elif cid in FALLBACK_NAMES:
            name_zh, name_en, element, weapon, rarity, sort_order = FALLBACK_NAMES[cid]
        else:
            name_zh = name_en = _humanize_slug(cid)
            element, weapon, rarity, sort_order = ("Physical", "Sword", 5, 100)

        elem_zh = ELEMENT_ZH.get(element, element)
        wpn_zh = WEAPON_ZH.get(weapon, weapon)
        body_type = actor_bt_by_slug.get(slug) or BODYTYPE_FALLBACK.get(cid, "girl")
        def_wpn_id = char_wpn.get(cid, "")
        linked_weapons = []
        if def_wpn_id:
            wn_zh, wn_en = item_names.get(def_wpn_id, (def_wpn_id, def_wpn_id))
            linked_weapons.append({
                "id": def_wpn_id,
                "nameZh": wn_zh,
                "nameEn": wn_en,
                "prefabPath": raw_weapons.get(def_wpn_id, ("", -1))[0],
                "role": "recommended",
            })
        for wstem in sorted(set(weapons_by_slug.get(slug, []))):
            linked_weapons.append({
                "id": wstem,
                "nameZh": _humanize_slug(wstem),
                "nameEn": _humanize_slug(wstem),
                "prefabPath": raw_weapons.get(wstem, ("", -1))[0],
                "role": "signature_prop",
            })

        linked_props = [
            {
                "id": pstem,
                "nameZh": _humanize_slug(pstem),
                "nameEn": _humanize_slug(pstem),
                "prefabPath": raw_props.get(pstem, ("", -1))[0],
            }
            for pstem in sorted(set(props_by_slug.get(slug, [])))
        ]
        anim_tree = build_anim_tree(slug, anims_by_slug.get(slug, []), "operator", body_type=body_type, cid=cid)
        pot_paths = sorted(set(potential_by_slug.get(slug, [])))
        unmasked_key = f"{cid}unmasked"
        unmasked_prefab = post_npcs.get(unmasked_key, ("", -1))[0]
        entry = {
            "id": cid,
            "kind": "operator",
            "nameZh": name_zh,
            "nameEn": name_en,
            "tagZh": f"{rarity}★ · {elem_zh} · {wpn_zh}",
            "tagEn": f"{rarity}★ · {element} · {weapon}",
            "element": element,
            "weapon": weapon,
            "rarity": rarity,
            "sortOrder": sort_order,
            "bodyType": body_type,
            "playable3d": True,
            "prefabPath": prefab_path,
            "prefabBundleId": prefab_bid,
            "trackPath": track_path,
            "trackBundleId": track_bid,
            "portraitPath": port_path,
            "portraitBundleId": port_bid,
            "warfarinRoute": {
                "kind": "operator",
                "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{cid}.glb",
                "primarySource": "local_vfs",
            },
            "children": {
                "variants": {
                    "unmasked": bool(unmasked_prefab) or cid in ("chr_0002_endminm", "chr_0003_endminf"),
                    "unmaskedPrefabPath": unmasked_prefab,
                    "potential": pot_paths[:8],
                },
                "animations": anim_tree,
                "expressions": {"supported": True, "featuredCount": 14, "totalCount": 103},
                "weapons": linked_weapons,
                "props": linked_props,
                "camerasAndLights": {
                    "hasTrack": bool(track_path),
                    "trackPath": track_path,
                    "hasVolume": bool(track_path),
                },
            },
        }
        op_list.append(entry)

    op_list.sort(key=lambda o: (priority.get(o["id"], o["sortOrder"]), o["id"]))
    for o in op_list:
        shown["operator"].append(o["id"])
        models[o["id"]] = o

    # 2. NPCs partitioned into npc (major) / minor / generic
    # 2a. Major story NPCs & special non-UI actor postmodels (e.g. chr_0037_minghe*, chr_0038_purrche, p_actor_*)
    seen_npc_names_zh: set[str] = set()
    for pcid in sorted(post_npcs):
        if pcid in ui_models or pcid.endswith("unmasked"):
            continue
        ppath, pbid = post_npcs[pcid]
        base_cid = re.sub(r"(?:02|03|ink)$", "", pcid)
        row = char_rows.get(pcid) or char_rows.get(base_cid)
        if row:
            n_zh, n_en = row["nameZh"], row["nameEn"]
            if pcid != base_cid:
                suf = pcid.removeprefix(base_cid)
                n_zh = f"{n_zh} ({suf})"
                n_en = f"{n_en} ({suf})"
        elif pcid in FALLBACK_NAMES or base_cid in FALLBACK_NAMES:
            fb = FALLBACK_NAMES.get(pcid) or FALLBACK_NAMES[base_cid]
            n_zh, n_en = fb[0], fb[1]
            if pcid != base_cid and pcid not in FALLBACK_NAMES:
                suf = pcid.removeprefix(base_cid)
                n_zh = f"{n_zh} ({suf})"
                n_en = f"{n_en} ({suf})"
        else:
            n_zh = n_en = _humanize_slug(pcid)
        slug = pcid.split("_")[-1]
        shown["npc"].append(pcid)
        seen_npc_names_zh.add(n_zh)
        models[pcid] = {
            "id": pcid,
            "kind": "npc",
            "nameZh": n_zh,
            "nameEn": n_en,
            "tagZh": "主要NPC · 剧情角色",
            "tagEn": "Major NPC · Actor",
            "playable3d": False,
            "prefabPath": ppath,
            "prefabBundleId": pbid,
            "warfarinRoute": {"kind": "npc", "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{pcid}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": build_anim_tree(slug, anims_by_slug.get(slug, []), "npc"),
                "expressions": {"supported": True, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 2b. Deduplicated npctable named story & minor NPCs (excluding QA/test variants and operator duplicates)
    op_names_zh = {models[cid]["nameZh"] for cid in shown["operator"]}
    dedup_table_npcs: dict[str, tuple[str, str, bool]] = {}
    for raw_nid in sorted(npc_names):
        if any(bad in raw_nid for bad in ("_test", "_qa", "cfg_")):
            continue
        if raw_nid.startswith(("npc_chr_", "npc_obj_")):
            continue
        n_zh, n_en = npc_names[raw_nid]
        if n_zh in op_names_zh and not raw_nid.startswith("npc_0001_"):
            continue
        norm_nid = re.sub(r"_(?:i\d+|g\d+(?:_i\d+)?|spaceship(?:_i\d+)?)$", "", raw_nid)
        is_major = raw_nid.startswith(("npc_spl_", "npc_0001_", "npc_0004_", "npc_0005_"))
        dedup_table_npcs.setdefault(f"{norm_nid}::{n_zh}", (norm_nid, raw_nid, is_major))

    seen_major_key: set[str] = set()
    for _, (norm_nid, raw_nid, is_major) in sorted(dedup_table_npcs.items()):
        n_zh, n_en = npc_names[raw_nid]
        if norm_nid in models:
            continue
        dedup_key = f"{'M' if is_major else 'm'}:{n_zh}"
        if dedup_key in seen_major_key or (is_major and n_zh in seen_npc_names_zh):
            continue
        seen_major_key.add(dedup_key)
        kind = "npc" if is_major else "minor"
        shown[kind].append(norm_nid)
        models[norm_nid] = {
            "id": norm_nid,
            "kind": kind,
            "nameZh": n_zh,
            "nameEn": n_en,
            "tagZh": "主要NPC · 剧情" if is_major else "次要NPC · 具名角色",
            "tagEn": "Major NPC" if is_major else "Minor NPC",
            "playable3d": False,
            "prefabPath": f"tablecfg://npctable/{raw_nid}",
            "prefabBundleId": -1,
            "warfarinRoute": {"kind": kind, "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{norm_nid}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": build_anim_tree(norm_nid, [], kind),
                "expressions": {"supported": True, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 2c. Deduplicated prefab NPCs from gameplay/npc/ (_static + _variant collapsed into one model)
    npc_prefab_groups: dict[str, dict] = {}
    for nstem in sorted(raw_npcs):
        npath, nbid = raw_npcs[nstem]
        base_tpl = re.sub(r"^p_", "", re.sub(r"_(variant|static)(_runtime)?$", "", nstem))
        grp = npc_prefab_groups.setdefault(base_tpl, {"prefabPath": npath, "bid": nbid, "hasStatic": False})
        if nstem.endswith("_static"):
            grp["hasStatic"] = True
        elif "_variant" in nstem:
            grp["prefabPath"] = npath
            grp["bid"] = nbid

    for base_tpl, grp in sorted(npc_prefab_groups.items()):
        tname = npc_names.get(base_tpl) or npc_names.get(f"{base_tpl}_g01")
        is_major_prefab = base_tpl.startswith(("actor_", "npc_spl_", "npc_chr_")) or "spl_" in base_tpl
        kind = "npc" if is_major_prefab else ("minor" if (tname or "_face_" in base_tpl) else "generic")
        n_zh, n_en = tname if tname else (_humanize_slug(base_tpl), _humanize_slug(base_tpl))
        nid = base_tpl if base_tpl not in models else f"{base_tpl}_prefab"
        shown[kind].append(nid)
        models[nid] = {
            "id": nid,
            "kind": kind,
            "nameZh": n_zh,
            "nameEn": n_en,
            "tagZh": "主要NPC" if kind == "npc" else ("次要NPC" if kind == "minor" else "通用NPC"),
            "tagEn": "Major NPC" if kind == "npc" else ("Minor NPC" if kind == "minor" else "Generic NPC"),
            "playable3d": False,
            "prefabPath": grp["prefabPath"],
            "prefabBundleId": grp["bid"],
            "warfarinRoute": {"kind": kind, "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{nid}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"staticVariant": grp["hasStatic"], "potential": []},
                "animations": build_anim_tree(base_tpl, [], kind),
                "expressions": {"supported": True, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 3. Weapons
    for wstem in sorted(raw_weapons):
        wpath, wbid = raw_weapons[wstem]
        iname = item_names.get(wstem)
        w_zh, w_en = iname if iname else (_humanize_slug(wstem), _humanize_slug(wstem))
        kind_tag = "单手剑" if "sword" in wstem else ("重剑" if "claym" in wstem else ("长柄" if "lance" in wstem else ("手铳" if "pistol" in wstem else ("施术单元" if "funnel" in wstem or "wand" in wstem else "专属道具武器"))))
        shown["weapon"].append(wstem)
        models[wstem] = {
            "id": wstem,
            "kind": "weapon",
            "nameZh": w_zh,
            "nameEn": w_en,
            "tagZh": f"武器 · {kind_tag}",
            "tagEn": f"Weapon · {_humanize_slug(wstem.split('_')[1] if '_' in wstem else 'prop')}",
            "playable3d": False,
            "prefabPath": wpath,
            "prefabBundleId": wbid,
            "warfarinRoute": {"kind": "weapon", "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{wstem}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": {"totalCount": 0, "counts": {}, "featured": {}, "all": []},
                "expressions": {"supported": False, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 4. Props
    for pstem in sorted(raw_props):
        ppath, pbid = raw_props[pstem]
        shown["prop"].append(pstem)
        lbl = _humanize_slug(pstem)
        models[pstem] = {
            "id": pstem,
            "kind": "prop",
            "nameZh": lbl,
            "nameEn": lbl,
            "tagZh": "道具 / 挂件",
            "tagEn": "Prop / Attachment",
            "playable3d": False,
            "prefabPath": ppath,
            "prefabBundleId": pbid,
            "warfarinRoute": {"kind": "prop", "modelGlb": f"{WARFARIN_CDN_ROOT}/props/{pstem}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": {"totalCount": 0, "counts": {}, "featured": {}, "all": []},
                "expressions": {"supported": False, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 5. Enemies (dedup base eid)
    for eid in sorted(raw_enemies):
        epath, ebid = raw_enemies[eid]
        e_zh, e_en = enemy_names.get(eid, (_humanize_slug(eid), _humanize_slug(eid)))
        slug = eid.split("_")[-1]
        ec_tree = build_anim_tree(slug, anims_by_slug.get(f"eny:{slug}", []), "enemy")
        shown["enemy"].append(eid)
        models[eid] = {
            "id": eid,
            "kind": "enemy",
            "nameZh": e_zh,
            "nameEn": e_en,
            "tagZh": "敌人 · UIModel" if "_uimodel" in epath.lower() else "敌人 · BattleActor",
            "tagEn": "Enemy · UIModel" if "_uimodel" in epath.lower() else "Enemy · BattleActor",
            "playable3d": False,
            "prefabPath": epath,
            "prefabBundleId": ebid,
            "warfarinRoute": {"kind": "enemy", "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{eid}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": ec_tree,
                "expressions": {"supported": False, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [{"id": Path(x).stem, "prefabPath": x} for x in sorted(ability_by_eny.get(eid, []))[:8]],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 6. Facilities (prefabs + int_fac_* postmodels + named FactoryBuildingTable entries)
    merged_fac_ids = sorted(set(raw_facilities.keys()) | set(fac_names.keys()))
    for fstem in merged_fac_ids:
        if any(skip in fstem for skip in ("buildingname", "buildingsocial", "indicator", "grid_cell")):
            continue
        fpath, fbid = raw_facilities.get(fstem, (f"tablecfg://factorybuildingtable/{fstem}", -1))
        fname = fac_names.get(fstem) or fac_names.get(f"{fstem}_1")
        f_zh, f_en = fname if fname else (_humanize_slug(fstem), _humanize_slug(fstem))
        shown["facility"].append(fstem)
        models[fstem] = {
            "id": fstem,
            "kind": "facility",
            "nameZh": f_zh,
            "nameEn": f_en,
            "tagZh": "工业 / 基建设备" if fbid != -1 else "工业建筑 (TableCfg)",
            "tagEn": "Facility" if fbid != -1 else "Facility (TableCfg)",
            "playable3d": False,
            "prefabPath": fpath,
            "prefabBundleId": fbid,
            "warfarinRoute": {"kind": "facility", "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{fstem}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": {"totalCount": 0, "counts": {"states": 4}, "featured": {}, "all": []},
                "expressions": {"supported": False, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    # 7. Wildlife (real animal/critter prefabs + gameplayandenvironmentalnpc npc_obj_* entities)
    merged_wild: dict[str, tuple[str, int]] = dict(raw_wildlife)
    for eid_env in env_npc_ids:
        merged_wild.setdefault(eid_env, (f"tablecfg://gameplayandenvironmentalnpc/{eid_env}", -1))
    for wlstem in sorted(merged_wild):
        wlpath, wlbid = merged_wild[wlstem]
        lbl = _humanize_slug(wlstem)
        shown["wildlife"].append(wlstem)
        models[wlstem] = {
            "id": wlstem,
            "kind": "wildlife",
            "nameZh": lbl,
            "nameEn": lbl,
            "tagZh": "野外生物 / 生态体" if wlbid != -1 else "生态生物 (TableCfg)",
            "tagEn": "Wildlife" if wlbid != -1 else "Wildlife (TableCfg)",
            "playable3d": False,
            "prefabPath": wlpath,
            "prefabBundleId": wlbid,
            "warfarinRoute": {"kind": "animal", "modelGlb": f"{WARFARIN_CDN_ROOT}/models/{wlstem}.glb", "primarySource": "local_vfs"},
            "children": {
                "variants": {"potential": []},
                "animations": {"totalCount": 0, "counts": {}, "featured": {}, "all": []},
                "expressions": {"supported": False, "featuredCount": 0, "totalCount": 0},
                "weapons": [],
                "props": [],
                "camerasAndLights": {"hasTrack": False, "trackPath": "", "hasVolume": False},
            },
        }

    counts = {k: len(v) for k, v in shown.items()}
    return {
        "format": "warfarin-v8-vfs",
        "version": 2,
        "manifestVersion": manifest.version,
        "gameRoot": str(resolve_game_root()),
        "categories": [{**c, "count": counts[c["id"]]} for c in CATEGORY_META],
        "shown": shown,
        "counts": counts,
        "totalCount": sum(counts.values()),
        "models": models,
        "operators": op_list,
    }


def scan_catalog(force: bool = False) -> dict:
    game_root = resolve_game_root()
    game = Game(game_root)
    manifest = game.manifest()

    if not force and WARFARIN_CATALOG_PATH.is_file() and CATALOG_CACHE_PATH.is_file():
        try:
            full_cat = json.loads(WARFARIN_CATALOG_PATH.read_text(encoding="utf-8"))
            if full_cat.get("manifestVersion") == manifest.version and full_cat.get("format") == "warfarin-v8-vfs":
                return full_cat
        except Exception:
            pass

    rec = game.group("42A8FCA6")
    full_payload = _scan_full_catalog(game, manifest, rec)
    ops_payload = {
        "version": 2,
        "manifestVersion": manifest.version,
        "gameRoot": str(game_root),
        "count": len(full_payload["operators"]),
        "operators": full_payload["operators"],
    }
    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    tmp_full = WARFARIN_CATALOG_PATH.with_suffix(".json.tmp")
    tmp_full.write_text(json.dumps(full_payload, ensure_ascii=False), encoding="utf-8")
    tmp_full.replace(WARFARIN_CATALOG_PATH)

    tmp_ops = CATALOG_CACHE_PATH.with_suffix(".json.tmp")
    tmp_ops.write_text(json.dumps(ops_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_ops.replace(CATALOG_CACHE_PATH)
    return full_payload


def extract_portrait(char_id: str) -> Path | None:
    PORTRAITS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out_png = PORTRAITS_CACHE_DIR / f"{char_id}.png"
    if out_png.is_file():
        return out_png
    catalog = scan_catalog(force=False)
    entry = next((o for o in catalog["operators"] if o["id"] == char_id), None)
    if not entry or entry.get("portraitBundleId", -1) < 0:
        return None
    game = Game(resolve_game_root())
    manifest = game.manifest()
    env = UnityPy.Environment()
    bname, _ = manifest.bundle(entry["portraitBundleId"])
    load_bundle(env, game.bundle(bname), bname, False)
    for obj in env.objects:
        if obj.type.name in ("Texture2D", "Sprite"):
            try:
                data = obj.read()
                if getattr(data, "m_Name", "").lower() == char_id.lower() or obj.type.name == "Texture2D":
                    img = data.image
                    tmp = PORTRAITS_CACHE_DIR / f"{char_id}.tmp.png"
                    img.save(tmp)
                    tmp.replace(out_png)
                    return out_png
            except Exception:
                pass
    return None


def _pptr_key(pp) -> tuple[str, int] | None:
    if not pp or not pp.path_id:
        return None
    target = pp.deref()
    return (target.assets_file.name, target.path_id)


def _extract_volume_from_track(manifest, game: Game, track_bid: int) -> dict:
    if track_bid < 0:
        return {}
    env = load_with_deps(manifest, game, track_bid)
    gos = {o.path_id: o.read().m_Name for o in env.objects if o.type.name == "GameObject"}
    candidates: list[tuple[int, dict]] = []
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        try:
            t = obj.read_typetree()
        except Exception:
            continue
        if "charLightVolumeData" not in t:
            continue
        v = t["charLightVolumeData"]
        gname = gos.get(t.get("m_GameObject", {}).get("m_PathID", 0), "").lower()
        prio = 0 if "overview" in gname else (1 if "document" in gname else 2)
        candidates.append((prio, v))
    if not candidates:
        return {}
    candidates.sort(key=lambda x: x[0])
    v = candidates[0][1]

    def gval(k: str, default=None):
        item = v.get(k)
        return item.get("m_Value", default) if isinstance(item, dict) else default

    def gstate(k: str) -> int:
        item = v.get(k)
        return int(item.get("overrideState", 0)) if isinstance(item, dict) else 0

    bias_v = gval("charCameraFollowMainLightBias", {"x": 32.0, "y": -20.0})
    return {
        "yaw": float(bias_v.get("y", -20.0)),
        "pitch": float(bias_v.get("x", 32.0)),
        "mode": int(gval("charMainLightMode", 1)),
        "mult": float(gval("charMainLightMultiplier", 1.1)),
        "envMult": float(gval("charEnvLightMultiplier", 0.5)),
        "rangeBias": float(gval("charMainLightRangeBias", -0.10)),
        "faceSdfBias": float(gval("charMainLightFaceSDFBias", 0.0)),
        "ignoreShadow": int(gval("charIgnoreMainLightShadow", 0)),
        "skinColor": gval("charSkinMainLightOverrideColor"),
        "skinColorOverride": gstate("charSkinMainLightOverrideColor"),
        "shadowTint": gval("charShadowTintColor"),
        "shadowTintOverride": gstate("charShadowTintColor"),
        "skinShadowTint": gval("charSkinShadowTintColor"),
        "skinShadowTintOverride": gstate("charSkinShadowTintColor"),
        "autoRim": int(gval("charAutoRimEnable", 0)),
        "autoRimColor": gval("charAutoRimColor"),
        "autoRimIntensity": float(gval("charAutoRimIntensity", 1.0)),
        "autoRimWidth": float(gval("charAutoRimWidth", 0.4)),
    }


def _infer_body_type(char_id: str, bip_height: float, node_names: set[str], fallback: str) -> str:
    if char_id == "chr_0018_dapan" or any("panda" in n.lower() for n in node_names):
        return "panda"
    if fallback in ("male", "boy"):
        return "male" if bip_height >= 1.0 else "boy"
    return "lady" if bip_height >= 0.99 else "girl"


def extract_operator(char_id: str, out_dir: Path | None = None) -> dict:
    catalog = scan_catalog(force=False)
    entry = next((o for o in catalog["operators"] if o["id"] == char_id), None)
    if not entry:
        raise KeyError(f"Operator {char_id} not found in Endfield VFS catalog")

    final_dir = out_dir or (OPERATORS_CACHE_DIR / char_id)
    glb_final = final_dir / "uimodel.glb"
    manifest_final = final_dir / "manifest.json"
    meta_final = final_dir / "meta.json"
    if glb_final.is_file() and manifest_final.is_file() and meta_final.is_file():
        return json.loads(meta_final.read_text(encoding="utf-8"))

    work_dir = final_dir.parent / f".{char_id}.tmp.{os.getpid()}"
    if work_dir.exists():
        shutil.rmtree(work_dir, ignore_errors=True)
    tex_dir = work_dir / "textures"
    tex_dir.mkdir(parents=True, exist_ok=True)

    game = Game(resolve_game_root())
    manifest = game.manifest()
    env = load_with_deps(manifest, game, entry["prefabBundleId"])

    tr_by_key: dict[tuple[str, int], object] = {}
    go_by_key: dict[tuple[str, int], object] = {}
    smr_by_tr_key: dict[tuple[str, int], tuple[object, object]] = {}
    mr_by_tr_key: dict[tuple[str, int], tuple[object, object]] = {}
    cloth_objs = []
    root_tr_key = None

    for obj in env.objects:
        if obj.type.name == "GameObject":
            go = obj.read()
            if go.m_Name.lower() == Path(entry["prefabPath"]).stem.lower():
                for cp in go.m_Components:
                    co = cp.deref()
                    if co and co.type.name == "Transform":
                        root_tr_key = (co.assets_file.name, co.path_id)
                        break
        elif obj.type.name == "Transform":
            tr = obj.read()
            tk = (obj.assets_file.name, obj.path_id)
            gk = _pptr_key(tr.m_GameObject)
            go = tr.m_GameObject.read()
            tr_by_key[tk] = tr
            go_by_key[tk] = go
            if gk:
                go_by_key[gk] = go
        elif obj.type.name == "SkinnedMeshRenderer":
            smr = obj.read()
            go = smr.m_GameObject.read()
            for cp in go.m_Components:
                co = cp.deref()
                if co and co.type.name == "Transform":
                    smr_by_tr_key[(co.assets_file.name, co.path_id)] = (smr, go)
                    break
        elif obj.type.name == "MeshRenderer":
            mr = obj.read()
            go = mr.m_GameObject.read()
            for cp in go.m_Components:
                co = cp.deref()
                if co and co.type.name == "Transform":
                    mr_by_tr_key[(co.assets_file.name, co.path_id)] = (mr, go)
                    break
        elif obj.type.name == "MonoBehaviour":
            try:
                scr = obj.read().m_Script.read()
                if "Magica" in scr.m_Name or "Collider" in scr.m_Name:
                    cloth_objs.append((scr.m_Name, obj))
            except Exception:
                pass

    if root_tr_key is None:
        # Find Transform with no parent whose GameObject matches chr_*
        for tk, tr in tr_by_key.items():
            if not tr.m_Father.path_id and char_id in go_by_key[tk].m_Name.lower():
                root_tr_key = tk
                break
    if root_tr_key is None:
        raise RuntimeError(f"Root Transform missing in {entry['prefabPath']}")

    def is_go_active_hier(tk) -> bool:
        cur = tk
        while cur and cur in tr_by_key:
            go = go_by_key.get(cur)
            if not go or not bool(getattr(go, "m_IsActive", True)):
                return False
            tr = tr_by_key[cur]
            if not tr.m_Father.path_id:
                break
            cur = _pptr_key(tr.m_Father)
        return True

    ordered_tr_keys: list[tuple[str, int]] = []
    tr_to_node_idx: dict[tuple[str, int], int] = {}

    def walk(tk) -> None:
        if tk in tr_to_node_idx or tk not in tr_by_key:
            return
        tr_to_node_idx[tk] = len(ordered_tr_keys)
        ordered_tr_keys.append(tk)
        for ch in tr_by_key[tk].m_Children:
            ck = _pptr_key(ch)
            if ck:
                walk(ck)

    walk(root_tr_key)

    bip_pos = [0.0, 0.9459277, 0.0]
    node_names: set[str] = set()
    gltf_nodes = []
    for tk in ordered_tr_keys:
        tr = tr_by_key[tk]
        go = go_by_key[tk]
        node_names.add(go.m_Name)
        lp = tr.m_LocalPosition
        lr = tr.m_LocalRotation
        ls = tr.m_LocalScale
        pos_g = [-float(lp.x), float(lp.y), float(lp.z)]
        if go.m_Name == "Bip001":
            bip_pos = list(pos_g)
        node = {
            "name": go.m_Name,
            "translation": pos_g,
            "rotation": [float(lr.x), -float(lr.y), -float(lr.z), float(lr.w)],
            "scale": [float(ls.x), float(ls.y), float(ls.z)],
        }
        children = []
        for ch in tr.m_Children:
            ck = _pptr_key(ch)
            if ck in tr_to_node_idx:
                children.append(tr_to_node_idx[ck])
        if children:
            node["children"] = children
        gltf_nodes.append(node)

    exported_tex: dict[str, str] = {}
    tex_sizes: dict[str, list[int]] = {}
    tex_srgb: dict[str, bool] = {}
    tex_wraps: dict[str, list[int]] = {}
    mat_idx_by_key: dict[tuple[str, int], int] = {}
    gltf_materials: list[dict] = []

    def ensure_material(mp):
        mo = mp.deref()
        mkey = (mo.assets_file.name, mo.path_id)
        if mkey in mat_idx_by_key:
            idx = mat_idx_by_key[mkey]
            return idx, gltf_materials[idx]

        md = mo.parse_as_dict()
        mname = md.get("m_Name", "Material")
        sp = md.get("m_SavedProperties", {})
        texs = {}
        for k, v in sp.get("m_TexEnvs", []):
            tp = v.get("m_Texture", {})
            if tp.get("m_PathID"):
                to = PPtr(m_FileID=tp["m_FileID"], m_PathID=tp["m_PathID"], assetsfile=mo.assets_file).deref()
                td = to.parse_as_object()
                tname = td.m_Name
                if tname not in exported_tex:
                    img = td.image
                    img.save(tex_dir / f"{tname}.png")
                    exported_tex[tname] = f"/textures/native_{char_id}/{tname}.png"
                    tex_sizes[tname] = [img.width, img.height]
                    tex_srgb[tname] = bool(int(getattr(td, "m_ColorSpace", 1)) == 1)
                    ts = getattr(td, "m_TextureSettings", None)
                    tex_wraps[tname] = (
                        [int(getattr(ts, "m_WrapU", 0)), int(getattr(ts, "m_WrapV", 0))] if ts else [0, 0]
                    )
                texs[k] = {
                    "tex": tname,
                    "url": exported_tex[tname],
                    "scale": [float(v["m_Scale"]["x"]), float(v["m_Scale"]["y"])],
                    "offset": [float(v["m_Offset"]["x"]), float(v["m_Offset"]["y"])],
                }

        floats = {k: float(v) for k, v in sp.get("m_Floats", [])}
        colors = {k: [float(v["r"]), float(v["g"]), float(v["b"]), float(v["a"])] for k, v in sp.get("m_Colors", [])}
        keywords = list(md.get("m_ValidKeywords", md.get("m_ShaderKeywords", [])) or [])
        rq = int(md.get("m_CustomRenderQueue", -1))
        shader_type = infer_shader_type(mname)
        is_transparent = ("_ALPHABLEND_ON" in keywords) or (rq >= 2900) or (floats.get("_SurfaceType", 0) > 0.5)
        is_double_sided = (floats.get("_Cull", 2.0) == 0.0) or (floats.get("_CullMode", 2.0) == 0.0)
        mat_def = {
            "name": mname,
            "doubleSided": is_double_sided,
            "alphaMode": "BLEND" if is_transparent else "OPAQUE",
            "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.85},
            "extras": {"shaderType": shader_type, "renderQueue": rq, "keywords": keywords, "texs": texs, "floats": floats, "colors": colors},
        }
        idx = len(gltf_materials)
        gltf_materials.append(mat_def)
        mat_idx_by_key[mkey] = idx
        return idx, mat_def

    bin_buf = bytearray()
    buffer_views = []
    accessors = []

    def add_bv_acc(raw_bytes, target_bind, comp_type, acc_type, count, min_v=None, max_v=None):
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        byte_off = len(bin_buf)
        bin_buf.extend(raw_bytes)
        bv_idx = len(buffer_views)
        bv = {"buffer": 0, "byteOffset": byte_off, "byteLength": len(raw_bytes)}
        if target_bind is not None:
            bv["target"] = target_bind
        buffer_views.append(bv)
        acc = {"bufferView": bv_idx, "componentType": comp_type, "count": count, "type": acc_type}
        if min_v is not None:
            acc["min"] = min_v
        if max_v is not None:
            acc["max"] = max_v
        acc_idx = len(accessors)
        accessors.append(acc)
        return acc_idx

    # Determine whether this model uses _lod0 naming on SkinnedMeshRenderers
    has_any_lod0 = any("_lod0" in go.m_Name.lower() for _, go in smr_by_tr_key.values())
    gltf_meshes = []
    gltf_skins = []

    for tk in ordered_tr_keys:
        if tk not in smr_by_tr_key:
            continue
        smr, go = smr_by_tr_key[tk]
        gname_l = go.m_Name.lower()
        is_act = is_go_active_hier(tk) and bool(getattr(smr, "m_Enabled", True))
        if not is_act:
            continue
        if has_any_lod0 and "_lod0" not in gname_l:
            if any(x in gname_l for x in ("_lod1", "_lod2", "_lod3", "shadow", "collider")):
                continue
            # Also skip if a sibling/variant _lod0 exists for the same stem
            stem = re.sub(r"_lod\d+$", "", gname_l)
            if any("_lod0" in g2.m_Name.lower() and stem in g2.m_Name.lower() for _, g2 in smr_by_tr_key.values()):
                continue

        m = smr.m_Mesh.read()
        unpacked = unpack_unity_mesh(m)
        nv = len(unpacked["positions"])
        if nv == 0:
            continue
        node_idx = tr_to_node_idx[tk]

        primitives = []
        for s_idx, tri_list in enumerate(unpacked["submeshes"]):
            if s_idx >= len(smr.m_Materials):
                continue
            mp = smr.m_Materials[s_idx]
            if not mp.path_id:
                continue
            mat_idx, mat_def = ensure_material(mp)
            if mat_def["name"].endswith("_depthonly"):
                continue

            attrs = {}
            pos_flat = [c for p in unpacked["positions"] for c in p]
            mins = [min(p[k] for p in unpacked["positions"]) for k in range(3)]
            maxs = [max(p[k] for p in unpacked["positions"]) for k in range(3)]
            attrs["POSITION"] = add_bv_acc(struct.pack(f"<{len(pos_flat)}f", *pos_flat), 34962, 5126, "VEC3", nv, mins, maxs)
            nrm_flat = [c for n in unpacked["normals"] for c in n]
            attrs["NORMAL"] = add_bv_acc(struct.pack(f"<{len(nrm_flat)}f", *nrm_flat), 34962, 5126, "VEC3", nv)
            if unpacked["uv0"]:
                uv0_flat = [c for u in unpacked["uv0"] for c in u]
                attrs["TEXCOORD_0"] = add_bv_acc(struct.pack(f"<{len(uv0_flat)}f", *uv0_flat), 34962, 5126, "VEC2", nv)
            if unpacked["uv1"]:
                uv1_flat = [c for u in unpacked["uv1"] for c in u]
                attrs["TEXCOORD_1"] = add_bv_acc(struct.pack(f"<{len(uv1_flat)}f", *uv1_flat), 34962, 5126, "VEC2", nv)
            if unpacked["colors"]:
                col_flat = [c for col in unpacked["colors"] for c in col]
                attrs["COLOR_0"] = add_bv_acc(struct.pack(f"<{len(col_flat)}f", *col_flat), 34962, 5126, "VEC4", nv)
            if unpacked["bone_indices"] and unpacked["bone_weights"]:
                max_j = max(max(bi) for bi in unpacked["bone_indices"])
                j_flat = [c for bi in unpacked["bone_indices"] for c in bi]
                fmt_j, ctype_j = ("B", 5121) if max_j < 256 else ("H", 5123)
                attrs["JOINTS_0"] = add_bv_acc(struct.pack(f"<{len(j_flat)}{fmt_j}", *j_flat), 34962, ctype_j, "VEC4", nv)
                w_flat = [c for bw in unpacked["bone_weights"] for c in bw]
                attrs["WEIGHTS_0"] = add_bv_acc(struct.pack(f"<{len(w_flat)}f", *w_flat), 34962, 5126, "VEC4", nv)

            max_idx = max(tri_list) if tri_list else 0
            fmt_i, ctype_i = ("H", 5123) if max_idx < 65536 else ("I", 5125)
            idx_acc = add_bv_acc(struct.pack(f"<{len(tri_list)}{fmt_i}", *tri_list), 34963, ctype_i, "SCALAR", len(tri_list))
            primitives.append({"attributes": attrs, "indices": idx_acc, "material": mat_idx, "mode": 4})

        if len(smr.m_Materials) > len(unpacked["submeshes"]) and primitives:
            base_prim = primitives[-1]
            extra_mats = []
            for extra_mp in smr.m_Materials[len(unpacked["submeshes"]):]:
                if not extra_mp.path_id:
                    continue
                e_idx, e_def = ensure_material(extra_mp)
                if e_def["name"].endswith("_depthonly"):
                    continue
                if "hairt" in e_def["name"].lower():
                    extra_mats.append(e_idx)
                else:
                    primitives.append({"attributes": base_prim["attributes"], "indices": base_prim["indices"], "material": e_idx, "mode": 4})
            if extra_mats:
                base_prim["extras"] = {"extraMaterialIndices": extra_mats}

        if not primitives:
            continue

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({"name": m.m_Name, "primitives": primitives})
        gltf_nodes[node_idx]["mesh"] = mesh_idx

        joint_indices = [tr_to_node_idx[_pptr_key(bp)] for bp in smr.m_Bones if _pptr_key(bp) in tr_to_node_idx]
        ibm_flat = [val for mat in unpacked["bindposes"] for val in mat]
        ibm_acc = add_bv_acc(struct.pack(f"<{len(ibm_flat)}f", *ibm_flat), None, 5126, "MAT4", len(unpacked["bindposes"]))
        skin_idx = len(gltf_skins)
        skin_def = {"name": f"Skin_{go.m_Name}", "joints": joint_indices, "inverseBindMatrices": ibm_acc}
        rb_key = _pptr_key(smr.m_RootBone)
        if rb_key in tr_to_node_idx:
            skin_def["skeleton"] = tr_to_node_idx[rb_key]
        gltf_skins.append(skin_def)
        gltf_nodes[node_idx]["skin"] = skin_idx

    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)

    gltf_json = {
        "asset": {"version": "2.0", "generator": "jsspsi-studio VFS pipeline"},
        "scene": 0,
        "scenes": [{"name": f"{char_id}_uimodel", "nodes": [0]}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "skins": gltf_skins,
        "materials": gltf_materials,
        "buffers": [{"byteLength": len(bin_buf)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }
    json_bytes = json.dumps(gltf_json, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    with open(work_dir / "uimodel.glb", "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_buf), 0x004E4942))
        f.write(bin_buf)

    # Extract MagicaCloth2 (schema matched to web/magicacloth.js & assets/physics/*)
    colliders_out: dict[str, dict] = {}
    cloths_out: list[dict] = []

    def resolve_go_name(assets_file, m_game_object: dict) -> str:
        pid = m_game_object.get("m_PathID", 0) if isinstance(m_game_object, dict) else 0
        if not pid:
            return ""
        fid = int(m_game_object.get("m_FileID", 0))
        try:
            gobj = PPtr(m_FileID=fid, m_PathID=pid, assetsfile=assets_file).read()
            return getattr(gobj, "m_Name", "")
        except Exception:
            gk = (assets_file.name, pid)
            return go_by_key[gk].m_Name if gk in go_by_key else ""

    def tr_go_name(assets_file, tr_ptr: dict) -> tuple[tuple[str, int] | None, str]:
        pid = tr_ptr.get("m_PathID", 0) if isinstance(tr_ptr, dict) else 0
        if not pid:
            return None, ""
        fid = int(tr_ptr.get("m_FileID", 0))
        try:
            tr_obj = PPtr(m_FileID=fid, m_PathID=pid, assetsfile=assets_file).deref()
            tk = (tr_obj.assets_file.name, tr_obj.path_id)
            if tk in go_by_key:
                return tk, go_by_key[tk].m_Name
            return tk, tr_obj.read().m_GameObject.read().m_Name
        except Exception:
            return None, ""

    def start_end(param_obj, default_start: float, default_end: float) -> list[float]:
        if not isinstance(param_obj, dict):
            return [default_start, default_end]
        sv = float(param_obj.get("startValue", default_start))
        ev = float(param_obj.get("endValue", sv)) if param_obj.get("useEndValue", 1) else sv
        return [sv, ev]

    for sname, obj in cloth_objs:
        try:
            d = obj.read_typetree()
        except Exception:
            continue
        go_name = resolve_go_name(obj.assets_file, d.get("m_GameObject", {}))
        if sname == "MagicaCapsuleCollider":
            c = d.get("center", {})
            colliders_out[str(obj.path_id)] = {
                "name": go_name,
                "bone": go_name.replace("Magica Capsule Collider (", "").rstrip(")") if "(" in go_name else go_name,
                "center": [-float(c.get("x", 0.0)), float(c.get("y", 0.0)), float(c.get("z", 0.0))],
                "axis": int(d.get("axis", 0)),
                "length": float(d.get("length", 0.05)),
                "startRadius": float(d.get("startRadius", 0.03)),
                "endRadius": float(d.get("endRadius", 0.03)),
                "enabled": bool(d.get("m_Enabled", 1)),
            }
        elif sname == "MagicaSphereCollider":
            c = d.get("center", {})
            r = float(d.get("radius", 0.05))
            colliders_out[str(obj.path_id)] = {
                "name": go_name,
                "bone": go_name.replace("Magica Sphere Collider (", "").rstrip(")") if "(" in go_name else go_name,
                "center": [-float(c.get("x", 0.0)), float(c.get("y", 0.0)), float(c.get("z", 0.0))],
                "axis": 0,
                "length": 0.0,
                "startRadius": r,
                "endRadius": r,
                "enabled": bool(d.get("m_Enabled", 1)),
            }
        elif sname == "MagicaBoneCloth":
            target = d.get("clothTarget", {})
            roots: list[str] = []
            nodes: list[dict] = []
            for rb in target.get("rootList", []):
                rtk, rname = tr_go_name(obj.assets_file, rb)
                if not rtk or rtk not in tr_by_key or not rname:
                    continue
                roots.append(rname)
                # Walk chain depth first for depth normalization
                chain_nodes: list[tuple[tuple[str, int], int, int]] = []
                def collect_chain(tk_cur, p_local: int, depth_lvl: int) -> None:
                    cur_local = len(chain_nodes)
                    chain_nodes.append((tk_cur, p_local, depth_lvl))
                    tr_c = tr_by_key[tk_cur]
                    for ch in tr_c.m_Children:
                        ck = _pptr_key(ch)
                        if ck and ck in tr_by_key:
                            collect_chain(ck, cur_local, depth_lvl + 1)
                collect_chain(rtk, -1, 0)
                max_d = max((item[2] for item in chain_nodes), default=1) or 1
                base_idx = len(nodes)
                for loc_i, (tk_n, p_loc, dlvl) in enumerate(chain_nodes):
                    bname = go_by_key[tk_n].m_Name
                    p_idx = -1 if p_loc < 0 else (base_idx + p_loc)
                    p_bone = None if p_loc < 0 else go_by_key[chain_nodes[p_loc][0]].m_Name
                    nodes.append({
                        "index": base_idx + loc_i,
                        "bone": bname,
                        "parentIndex": p_idx,
                        "parentBone": p_bone,
                        "rootIndex": -1 if p_loc < 0 else base_idx,
                        "depth": round(dlvl / max_d, 4) if p_loc >= 0 else 0.0,
                    })

            team = d.get("teamData", {})
            col_ids = [
                str(cp["m_PathID"])
                for cp in team.get("colliderList", [])
                if isinstance(cp, dict) and cp.get("m_PathID")
            ]
            cp = d.get("clothParams", {})
            def fval(v, dflt: float) -> float:
                if isinstance(v, dict):
                    return float(v.get("startValue", v.get("value", dflt)))
                return float(v) if v is not None else float(dflt)

            grav = cp.get("gravity", {})
            gdir = cp.get("gravityDirection", {})
            cloths_out.append({
                "name": go_name,
                "enabled": bool(d.get("m_Enabled", 1)),
                "roots": roots,
                "colliders": col_ids,
                "nodes": nodes,
                "params": {
                    "drag": start_end(cp.get("drag"), 0.03, 0.04),
                    "gravity": fval(grav, 0.0) if cp.get("useGravity", 0) else 0.0,
                    "gravityDir": [-fval(gdir.get("x") if isinstance(gdir, dict) else 0.0, 0.0), fval(gdir.get("y") if isinstance(gdir, dict) else -1.0, -1.0), fval(gdir.get("z") if isinstance(gdir, dict) else 0.0, 0.0)],
                    "restoreRotation": start_end(cp.get("restoreRotation"), 0.03, 0.005),
                    "restoreRotation2": start_end(cp.get("restoreRotation2"), 0.3, 0.18),
                    "worldMoveInfluence": fval(cp.get("worldMoveInfluence"), 0.5),
                    "worldRotationInfluence": fval(cp.get("worldRotationInfluence"), 1.0),
                    "radius": start_end(cp.get("radius"), 0.01, 0.025),
                    "limitAngle": start_end(cp.get("clampRotationAngle"), 0.0, 180.0),
                    "useClampRotation": bool(cp.get("useClampRotation", 0)),
                    "useCollision": bool(cp.get("useCollision", 1)),
                },
            })

    # Attach exact bone transform name for colliders whose GO name didn't embed the bone in parens
    for sname, obj in cloth_objs:
        if sname not in ("MagicaCapsuleCollider", "MagicaSphereCollider"):
            continue
        pid_s = str(obj.path_id)
        if pid_s not in colliders_out:
            continue
        try:
            d = obj.read_typetree()
            go_ptr = d.get("m_GameObject", {})
            if go_ptr.get("m_PathID"):
                go_o = PPtr(m_FileID=int(go_ptr.get("m_FileID", 0)), m_PathID=go_ptr["m_PathID"], assetsfile=obj.assets_file).read()
                if go_o.m_Name in node_names:
                    colliders_out[pid_s]["bone"] = go_o.m_Name
                else:
                    for comp in getattr(go_o, "m_Components", []):
                        co = comp.deref()
                        if co and co.type.name == "Transform":
                            tr_o = co.read()
                            cur_tr = tr_o
                            while cur_tr.m_Father.path_id:
                                f_tr = cur_tr.m_Father.read()
                                fname = f_tr.m_GameObject.read().m_Name
                                if fname in node_names:
                                    colliders_out[pid_s]["bone"] = fname
                                    break
                                cur_tr = f_tr
                            break
        except Exception:
            pass

    (work_dir / "magicacloth.json").write_text(
        json.dumps({"colliders": colliders_out, "cloths": cloths_out}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    volume = _extract_volume_from_track(manifest, game, entry.get("trackBundleId", -1))
    bip_h = float(bip_pos[1]) if bip_pos[1] > 0.2 else 0.9459277
    body_type = _infer_body_type(char_id, bip_h, node_names, entry.get("bodyType", "girl"))
    meta = {
        "id": char_id,
        "prefab": entry["prefabPath"],
        "bip001Pos": bip_pos,
        "bipHeight": bip_h,
        "bodyType": body_type,
        "volume": volume,
        "extractedFromVfs": True,
    }
    (work_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (work_dir / "manifest.json").write_text(
        json.dumps({"maps": exported_tex, "sizes": tex_sizes, "srgb": tex_srgb, "wraps": tex_wraps}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    final_dir.parent.mkdir(parents=True, exist_ok=True)
    if final_dir.exists():
        shutil.rmtree(final_dir, ignore_errors=True)
    work_dir.replace(final_dir)
    return meta


def main() -> int:
    parser = argparse.ArgumentParser(description="Endfield VFS 1-to-1 catalog & on-demand extractor")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_scan = sub.add_parser("scan")
    p_scan.add_argument("--force", action="store_true")
    p_ext = sub.add_parser("extract")
    p_ext.add_argument("char_id")
    p_port = sub.add_parser("portrait")
    p_port.add_argument("char_id")

    args = parser.parse_args()
    if args.cmd == "scan":
        cat = scan_catalog(force=args.force)
        print(json.dumps({"ok": True, "format": cat.get("format"), "totalCount": cat.get("totalCount"), "counts": cat.get("counts"), "manifestVersion": cat["manifestVersion"]}, ensure_ascii=False))
        return 0
    if args.cmd == "extract":
        meta = extract_operator(args.char_id)
        print(json.dumps({"ok": True, "id": meta["id"], "bodyType": meta["bodyType"], "bipHeight": meta["bipHeight"]}))
        return 0
    if args.cmd == "portrait":
        p = extract_portrait(args.char_id)
        print(json.dumps({"ok": bool(p), "path": str(p) if p else ""}))
        return 0 if p else 1
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
