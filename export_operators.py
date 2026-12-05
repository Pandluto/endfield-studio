#!/usr/bin/env python3
"""General Endfield UIModel -> glTF 2.0 + MagicaCloth2 + Texture exporter.

Reuses low-level Unity mesh unpacking & bundle dependency loading from
export_native_uimodel.py to export multiple operators cleanly under:
  - assets/models/<char>_uimodel.glb
  - assets/models/<char>_meta.json
  - assets/physics/<char>_magicacloth.json
  - assets/textures/native_<char>/<tex>.png
  - assets/textures/native_manifest_<char>.json
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
from pathlib import Path

from export_native_uimodel import (
    Game,
    OUT_ROOT,
    PPtr,
    load_with_deps,
    unpack_unity_mesh,
)

DEFAULT_CHARS = [
    "chr_0002_endminm",
    "chr_0004_pelica",
    "chr_0016_laevat",
    "chr_0017_yvonne",
    "chr_0026_lastrite",
]

GAME_CFG_PATH = Path(r"D:\Mywork\终末地特效解包\配置.json")
VOLUMES_PATH = OUT_ROOT.parent / "scratch" / "operators_volumes.json"


def infer_shader_type(mat_name: str) -> str:
    """Classify Endfield UIModel material into local Warfarin shader families."""
    ml = mat_name.lower()
    if ml.startswith("m_fx_"):
        return "HGRP/CharacterNPR_VFX"
    if ml.startswith(("m_hairshadow_", "m_eyewhiteshadow_", "m_eyeshadow_")):
        return "HGRP/DecalShadow"
    if "face" in ml or "body" in ml:
        return "HGRP/CharacterNPR_Skin"
    if "hair" in ml:
        return "HGRP/CharacterNPR_Hair"
    if "iris" in ml or "brow" in ml:
        return "HGRP/CharacterNPR_Eye"
    return "HGRP/CharacterNPR"


def load_volumes() -> dict:
    """Load extracted per-operator volume_overview lighting overrides."""
    if not VOLUMES_PATH.exists():
        return {}
    return json.loads(VOLUMES_PATH.read_text("utf-8"))


def write_meta_only(char_id: str, manifest, game, volumes: dict) -> None:
    """Extract lightweight metadata (<char>_meta.json) without touching existing assets."""
    prefab_path = f"assets/beyond/dynamicassets/gameplay/prefabs/uimodels/{char_id}_uimodel.prefab"
    hits = [a for a in manifest.scan() if a.path.lower() == prefab_path]
    if not hits:
        print(f"[WARN] Prefab not found for {char_id}: {prefab_path}")
        return
    env = load_with_deps(manifest, game, hits[0].bundle)
    bip_pos = [0.0, 0.9459, 0.0022]
    for obj in env.objects:
        if obj.type.name == "Transform":
            tr = obj.read()
            go = tr.m_GameObject.read()
            if go.m_Name == "Bip001":
                lp = tr.m_LocalPosition
                bip_pos = [-float(lp.x), float(lp.y), float(lp.z)]
                break

    meta = {
        "id": char_id,
        "prefab": prefab_path,
        "bip001Pos": bip_pos,
        "bipHeight": bip_pos[1],
        "volume": volumes.get(char_id, {}),
    }
    meta_out = OUT_ROOT / "models" / f"{char_id}_meta.json"
    meta_out.parent.mkdir(parents=True, exist_ok=True)
    meta_out.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved meta: {meta_out} (bipHeight={bip_pos[1]:.4f})")


def export_operator(char_id: str, manifest, game, volumes: dict) -> dict:
    """Export one operator's glTF 2.0 model, textures, manifest, MagicaCloth JSON, and meta JSON."""
    prefab_path = f"assets/beyond/dynamicassets/gameplay/prefabs/uimodels/{char_id}_uimodel.prefab"
    hits = [a for a in manifest.scan() if a.path.lower() == prefab_path]
    if not hits:
        raise FileNotFoundError(f"Prefab not found in game manifest: {prefab_path}")

    print(f"\n=== Exporting {char_id} ===")
    env = load_with_deps(manifest, game, hits[0].bundle)

    tex_dir = OUT_ROOT / "textures" / f"native_{char_id}"
    tex_dir.mkdir(parents=True, exist_ok=True)
    model_out = OUT_ROOT / "models" / f"{char_id}_uimodel.glb"
    meta_out = OUT_ROOT / "models" / f"{char_id}_meta.json"
    manifest_out = OUT_ROOT / "textures" / f"native_manifest_{char_id}.json"
    physics_out = OUT_ROOT / "physics" / f"{char_id}_magicacloth.json"
    for p in (model_out, meta_out, manifest_out, physics_out):
        p.parent.mkdir(parents=True, exist_ok=True)

    # 1. Index Transforms, GameObjects, and active renderers
    tr_by_key = {}
    go_by_key = {}
    smr_by_tr_key = {}
    root_tr_key = None
    bip_pos = [0.0, 0.9459, 0.0022]

    for obj in env.objects:
        key = (obj.assets_file.name, obj.path_id)
        if obj.type.name == "Transform":
            tr = obj.read()
            tr_by_key[key] = tr
            go = tr.m_GameObject.read()
            go_by_key[key] = go
            if not tr.m_Father.path_id and go.m_Name.lower() == f"{char_id}_uimodel":
                root_tr_key = key
            if go.m_Name == "Bip001":
                lp = tr.m_LocalPosition
                bip_pos = [-float(lp.x), float(lp.y), float(lp.z)]
        elif obj.type.name == "SkinnedMeshRenderer":
            smr = obj.read()
            go = smr.m_GameObject.read()
            for comp in go.m_Components:
                co = comp.deref()
                if co.type.name == "Transform":
                    smr_by_tr_key[(co.assets_file.name, co.path_id)] = (smr, go)
                    break

    if root_tr_key is None:
        # Fallback: top-level Transform whose name contains char_id
        for tk, tr in tr_by_key.items():
            if not tr.m_Father.path_id and char_id in go_by_key[tk].m_Name.lower():
                root_tr_key = tk
                break
    assert root_tr_key is not None, f"Root Transform for {char_id} not found!"

    def pptr_key(pptr):
        if not pptr or not pptr.path_id:
            return None
        d = pptr.deref()
        return (d.assets_file.name, d.path_id)

    def is_go_active_hier(tk) -> bool:
        cur = tk
        visited = set()
        while cur and cur not in visited:
            visited.add(cur)
            go = go_by_key.get(cur)
            if not go or not bool(getattr(go, "m_IsActive", True)):
                return False
            tr = tr_by_key.get(cur)
            if not tr or not tr.m_Father.path_id:
                break
            cur = pptr_key(tr.m_Father)
        return True

    ordered_tr_keys = []
    tr_to_node_idx = {}

    def walk(tk):
        if tk in tr_to_node_idx or tk not in tr_by_key:
            return
        idx = len(ordered_tr_keys)
        tr_to_node_idx[tk] = idx
        ordered_tr_keys.append(tk)
        for ch in tr_by_key[tk].m_Children:
            ck = pptr_key(ch)
            if ck:
                walk(ck)

    walk(root_tr_key)
    print(f"  Hierarchy nodes: {len(ordered_tr_keys)} | Bip001={bip_pos}")

    gltf_nodes = []
    for tk in ordered_tr_keys:
        tr = tr_by_key[tk]
        go = go_by_key[tk]
        lp = tr.m_LocalPosition
        lr = tr.m_LocalRotation
        ls = tr.m_LocalScale
        children = []
        for ch in tr.m_Children:
            ck = pptr_key(ch)
            if ck in tr_to_node_idx:
                children.append(tr_to_node_idx[ck])
        node = {
            "name": go.m_Name,
            "translation": [-float(lp.x), float(lp.y), float(lp.z)],
            "rotation": [float(lr.x), -float(lr.y), -float(lr.z), float(lr.w)],
            "scale": [float(ls.x), float(ls.y), float(ls.z)],
        }
        if children:
            node["children"] = children
        gltf_nodes.append(node)

    # 2. Export textures & materials
    exported_tex = {}
    tex_sizes = {}
    tex_srgb = {}
    tex_wraps = {}
    mat_idx_by_key = {}
    gltf_materials = []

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
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.0,
                "roughnessFactor": 0.85,
            },
            "extras": {
                "shaderType": shader_type,
                "renderQueue": rq,
                "keywords": keywords,
                "texs": texs,
                "floats": floats,
                "colors": colors,
            },
        }
        idx = len(gltf_materials)
        gltf_materials.append(mat_def)
        mat_idx_by_key[mkey] = idx
        return idx, mat_def

    # 3. Binary buffer builder & active LOD0 meshes
    bin_buf = bytearray()
    buffer_views = []
    accessors = []

    def add_bv_acc(raw_bytes, target_bind, comp_type, acc_type, count, min_v=None, max_v=None, normalized=False):
        while len(bin_buf) % 4 != 0:
            bin_buf.append(0)
        byte_off = len(bin_buf)
        bin_buf.extend(raw_bytes)
        bv_idx = len(buffer_views)
        bv = {"buffer": 0, "byteOffset": byte_off, "byteLength": len(raw_bytes)}
        if target_bind is not None:
            bv["target"] = target_bind
        buffer_views.append(bv)
        acc = {
            "bufferView": bv_idx,
            "componentType": comp_type,
            "count": count,
            "type": acc_type,
        }
        if normalized:
            acc["normalized"] = True
        if min_v is not None:
            acc["min"] = min_v
        if max_v is not None:
            acc["max"] = max_v
        acc_idx = len(accessors)
        accessors.append(acc)
        return acc_idx

    gltf_meshes = []
    gltf_skins = []
    active_smr_nodes = []
    skipped_nodes = []

    for tk in ordered_tr_keys:
        if tk not in smr_by_tr_key:
            continue
        smr, go = smr_by_tr_key[tk]
        is_act = is_go_active_hier(tk) and bool(getattr(smr, "m_Enabled", True))
        if not is_act or "_lod0" not in go.m_Name.lower():
            skipped_nodes.append((go.m_Name, is_act))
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
            attrs["POSITION"] = add_bv_acc(
                struct.pack(f"<{len(pos_flat)}f", *pos_flat), 34962, 5126, "VEC3", nv, mins, maxs
            )
            nrm_flat = [c for n in unpacked["normals"] for c in n]
            attrs["NORMAL"] = add_bv_acc(
                struct.pack(f"<{len(nrm_flat)}f", *nrm_flat), 34962, 5126, "VEC3", nv
            )
            if unpacked["uv0"]:
                uv0_flat = [c for u in unpacked["uv0"] for c in u]
                attrs["TEXCOORD_0"] = add_bv_acc(
                    struct.pack(f"<{len(uv0_flat)}f", *uv0_flat), 34962, 5126, "VEC2", nv
                )
            if unpacked["uv1"]:
                uv1_flat = [c for u in unpacked["uv1"] for c in u]
                attrs["TEXCOORD_1"] = add_bv_acc(
                    struct.pack(f"<{len(uv1_flat)}f", *uv1_flat), 34962, 5126, "VEC2", nv
                )
            if unpacked["colors"]:
                col_flat = [c for col in unpacked["colors"] for c in col]
                attrs["COLOR_0"] = add_bv_acc(
                    struct.pack(f"<{len(col_flat)}f", *col_flat), 34962, 5126, "VEC4", nv
                )
            if unpacked["bone_indices"] and unpacked["bone_weights"]:
                max_j = max(max(bi) for bi in unpacked["bone_indices"])
                if max_j < 256:
                    j_flat = [c for bi in unpacked["bone_indices"] for c in bi]
                    attrs["JOINTS_0"] = add_bv_acc(
                        struct.pack(f"<{len(j_flat)}B", *j_flat), 34962, 5121, "VEC4", nv
                    )
                else:
                    j_flat = [c for bi in unpacked["bone_indices"] for c in bi]
                    attrs["JOINTS_0"] = add_bv_acc(
                        struct.pack(f"<{len(j_flat)}H", *j_flat), 34962, 5123, "VEC4", nv
                    )
                w_flat = [c for bw in unpacked["bone_weights"] for c in bw]
                attrs["WEIGHTS_0"] = add_bv_acc(
                    struct.pack(f"<{len(w_flat)}f", *w_flat), 34962, 5126, "VEC4", nv
                )

            max_idx = max(tri_list) if tri_list else 0
            if max_idx < 65536:
                idx_acc = add_bv_acc(
                    struct.pack(f"<{len(tri_list)}H", *tri_list), 34963, 5123, "SCALAR", len(tri_list)
                )
            else:
                idx_acc = add_bv_acc(
                    struct.pack(f"<{len(tri_list)}I", *tri_list), 34963, 5125, "SCALAR", len(tri_list)
                )

            primitives.append({
                "attributes": attrs,
                "indices": idx_acc,
                "material": mat_idx,
                "mode": 4,
            })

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
                    primitives.append({
                        "attributes": base_prim["attributes"],
                        "indices": base_prim["indices"],
                        "material": e_idx,
                        "mode": 4,
                    })
            if extra_mats:
                base_prim["extras"] = {"extraMaterialIndices": extra_mats}

        if not primitives:
            continue

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({"name": m.m_Name, "primitives": primitives})
        gltf_nodes[node_idx]["mesh"] = mesh_idx

        joint_indices = []
        for bp in smr.m_Bones:
            bk = pptr_key(bp)
            joint_indices.append(tr_to_node_idx[bk])
        ibm_flat = [v for mat in unpacked["bindposes"] for v in mat]
        ibm_acc = add_bv_acc(
            struct.pack(f"<{len(ibm_flat)}f", *ibm_flat), None, 5126, "MAT4", len(unpacked["bindposes"])
        )
        skin_idx = len(gltf_skins)
        skin_def = {
            "name": f"Skin_{go.m_Name}",
            "joints": joint_indices,
            "inverseBindMatrices": ibm_acc,
        }
        rb_key = pptr_key(smr.m_RootBone)
        if rb_key in tr_to_node_idx:
            skin_def["skeleton"] = tr_to_node_idx[rb_key]
        gltf_skins.append(skin_def)
        gltf_nodes[node_idx]["skin"] = skin_idx
        active_smr_nodes.append(
            (go.m_Name, nv, len(joint_indices), [gltf_materials[p["material"]]["name"] for p in primitives])
        )

    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)

    gltf_json = {
        "asset": {"version": "2.0", "generator": "jsspsi-studio native Unity exporter"},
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
    glb = bytearray()
    glb.extend(struct.pack("<III", 0x46546C67, 2, total_len))
    glb.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
    glb.extend(json_bytes)
    glb.extend(struct.pack("<II", len(bin_buf), 0x004E4942))
    glb.extend(bin_buf)

    model_out.write_bytes(bytes(glb))
    print(f"  GLB: {model_out} ({len(glb):,} bytes) | meshes={len(active_smr_nodes)} skipped={len(skipped_nodes)}")
    for nm, nv, jb, mn in active_smr_nodes:
        print(f"    + {nm}: verts={nv}, joints={jb}, mats={mn}")
    if skipped_nodes:
        print(f"    - skipped: {skipped_nodes}")

    manifest_out.write_text(
        json.dumps({"maps": exported_tex, "sizes": tex_sizes, "srgb": tex_srgb, "wrap": tex_wraps}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"  Textures: {len(exported_tex)} -> {manifest_out.name}")

    # 4. MagicaCloth physics export
    def deref_tr_name(pptr_dict, af):
        if not isinstance(pptr_dict, dict) or not pptr_dict.get("m_PathID"):
            return None
        o = PPtr(m_FileID=pptr_dict["m_FileID"], m_PathID=pptr_dict["m_PathID"], assetsfile=af).deref()
        return o.read().m_GameObject.read().m_Name

    colliders_out = {}
    cloths_out = []
    other_magica = set()

    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        mb = obj.read()
        sc = mb.m_Script.read() if mb.m_Script.path_id else None
        sname = sc.m_ClassName if sc else ""
        if sname in ("MagicaCapsuleCollider", "MagicaSphereCollider"):
            d = obj.parse_as_dict()
            go = mb.m_GameObject.read()
            parent_name = None
            for comp in go.m_Components:
                co = comp.deref()
                if co.type.name == "Transform":
                    tr_d = co.parse_as_dict()
                    parent_name = deref_tr_name(tr_d.get("m_Father"), co.assets_file)
                    break
            c = d.get("center", {})
            is_sphere = sname == "MagicaSphereCollider"
            sph_r = float(d.get("radius", 0.04))
            colliders_out[str(obj.path_id)] = {
                "name": go.m_Name,
                "bone": parent_name,
                "center": [-float(c.get("x", 0)), float(c.get("y", 0)), float(c.get("z", 0))],
                "axis": 0 if is_sphere else int(d.get("axis", 0)),
                "length": 0.0 if is_sphere else float(d.get("length", 0.05)),
                "startRadius": sph_r if is_sphere else float(d.get("startRadius", 0.04)),
                "endRadius": sph_r if is_sphere else float(d.get("endRadius", 0.04)),
                "enabled": bool(d.get("m_Enabled", 1)),
            }
        elif sname == "MagicaBoneCloth":
            d = obj.parse_as_dict()
            go = mb.m_GameObject.read()
            cd_pptr = d.get("clothData")
            cd = (
                PPtr(m_FileID=cd_pptr["m_FileID"], m_PathID=cd_pptr["m_PathID"], assetsfile=obj.assets_file)
                .deref()
                .parse_as_dict()
                if cd_pptr and cd_pptr.get("m_PathID")
                else {}
            )
            use_tr = [deref_tr_name(p, obj.assets_file) for p in d.get("useTransformList", [])]
            ct = d.get("clothTarget", {})
            roots = [deref_tr_name(p, obj.assets_file) for p in ct.get("rootList", [])] if isinstance(ct, dict) else []
            cp = d.get("clothParams", {})
            col_ids = [str(c.get("m_PathID")) for c in d.get("teamData", {}).get("colliderList", []) if c.get("m_PathID")]

            parents_idx = cd.get("parentList", [])
            depths = cd.get("vertexDepthList", [])
            roots_idx = cd.get("rootList", [])
            nodes = []
            for idx, bname in enumerate(use_tr):
                p_idx = parents_idx[idx] if idx < len(parents_idx) else -1
                nodes.append({
                    "index": idx,
                    "bone": bname,
                    "parentIndex": p_idx,
                    "parentBone": use_tr[p_idx] if 0 <= p_idx < len(use_tr) else None,
                    "rootIndex": roots_idx[idx] if idx < len(roots_idx) else -1,
                    "depth": float(depths[idx]) if idx < len(depths) else 0.0,
                })

            cloths_out.append({
                "name": go.m_Name,
                "enabled": bool(d.get("m_Enabled", 1)),
                "roots": roots,
                "colliders": col_ids,
                "nodes": nodes,
                "params": {
                    "drag": [float(cp.get("drag", {}).get("startValue", 0.03)), float(cp.get("drag", {}).get("endValue", 0.04))],
                    "gravity": float(cp.get("gravity", {}).get("startValue", 0.0)),
                    "gravityDir": [
                        -float(cp.get("gravityDirection", {}).get("x", 0)),
                        float(cp.get("gravityDirection", {}).get("y", -1)),
                        float(cp.get("gravityDirection", {}).get("z", 0)),
                    ],
                    "restoreRotation": [
                        float(cp.get("restoreRotation", {}).get("startValue", 0.03)),
                        float(cp.get("restoreRotation", {}).get("endValue", 0.005)),
                    ],
                    "restoreRotation2": [
                        float(cp.get("restoreRotation2", {}).get("startValue", 0.3)),
                        float(cp.get("restoreRotation2", {}).get("endValue", 0.18)),
                    ],
                    "worldMoveInfluence": float(cp.get("worldMoveInfluence", {}).get("startValue", 0.5)),
                    "worldRotationInfluence": float(cp.get("worldRotationInfluence", {}).get("startValue", 1.0)),
                    "radius": [
                        float(cp.get("radius", {}).get("startValue", 0.005)),
                        float(cp.get("radius", {}).get("endValue", 0.025)),
                    ],
                    "limitAngle": [
                        float(cp.get("clampRotationAngle", {}).get("startValue", 35.0)),
                        float(cp.get("clampRotationAngle", {}).get("endValue", 60.0)),
                    ],
                    "useClampRotation": bool(cp.get("useClampRotation", 0)),
                    "useCollision": bool(cp.get("useCollision", 1)),
                },
            })
        elif sname.startswith("Magica"):
            other_magica.add(sname)

    physics_out.write_text(
        json.dumps({"colliders": colliders_out, "cloths": cloths_out}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"  MagicaCloth: {len(colliders_out)} colliders, {len(cloths_out)} cloths (other={sorted(other_magica)})")

    meta = {
        "id": char_id,
        "prefab": prefab_path,
        "bip001Pos": bip_pos,
        "bipHeight": bip_pos[1],
        "volume": volumes.get(char_id, {}),
        "meshCount": len(active_smr_nodes),
        "textureCount": len(exported_tex),
    }
    meta_out.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def main():
    parser = argparse.ArgumentParser(description="Export multiple Endfield UIModels.")
    parser.add_argument("--chars", nargs="*", default=DEFAULT_CHARS, help="Operator IDs to export.")
    parser.add_argument("--meta-jsspsi", action="store_true", help="Also write chr_0036_jsspsi_meta.json without overwriting glb.")
    args = parser.parse_args()

    cfg = json.loads(GAME_CFG_PATH.read_text("utf-8"))
    game = Game(Path(cfg["game"]))
    manifest = game.manifest()
    volumes = load_volumes()

    if args.meta_jsspsi:
        write_meta_only("chr_0036_jsspsi", manifest, game, volumes)

    for ch in args.chars:
        export_operator(ch, manifest, game, volumes)


if __name__ == "__main__":
    main()
