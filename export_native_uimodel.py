"""Export chr_0036_jsspsi_uimodel.prefab + MagicaBoneCloth physics + native material metadata from local Endfield_Data (read-only)."""

import json
import math
import struct
import sys
from collections import deque
from pathlib import Path

sys.path.insert(0, r"D:\Mywork\终末地特效解包")
import UnityPy
from UnityPy.classes.PPtr import PPtr
from decode_endfield_vfs import decode_bundle
from game_files import Game

OUT_ROOT = Path(r"D:\Mywork\study-pcg\jsspsi-studio\assets")
MODEL_OUT = OUT_ROOT / "models" / "chr_0036_jsspsi_uimodel.glb"
PHYSICS_OUT = OUT_ROOT / "physics" / "jsspsi_magicacloth.json"
TEX_DIR = OUT_ROOT / "textures" / "native"
MANIFEST_OUT = OUT_ROOT / "textures" / "native_manifest.json"

MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
PHYSICS_OUT.parent.mkdir(parents=True, exist_ok=True)
TEX_DIR.mkdir(parents=True, exist_ok=True)


def load_bundle(env, raw, name, is_dep):
    if raw.startswith((b"UnityFS\0", b"UnityWeb\0", b"UnityRaw\0")):
        env.load_file(raw, name=name, is_dependency=is_dep)
        return
    for nn, nd in decode_bundle(raw):
        if env.get_cab(nn) is None:
            env.load_file(nd, name=nn, is_dependency=is_dep)


def load_with_deps(manifest, game, bundle_id):
    env = UnityPy.Environment()
    loaded = set()
    q = deque([(bundle_id, False)])
    while q:
        bid, is_dep = q.popleft()
        if bid in loaded:
            continue
        loaded.add(bid)
        bname, deps = manifest.bundle(bid)
        load_bundle(env, game.bundle(bname), bname, is_dep)
        for d in deps:
            if d not in loaded:
                q.append((d, True))
    return env


def dec_oct_sn10(u):
    def s10(v):
        v &= 0x3FF
        return (v - 1024 if v >= 512 else v) / 511.0

    x = s10(u)
    y = s10(u >> 10)
    z = 1.0 - abs(x) - abs(y)
    if z < 0.0:
        x, y = (1.0 - abs(y)) * (1.0 if x >= 0.0 else -1.0), (1.0 - abs(x)) * (1.0 if y >= 0.0 else -1.0)
    l = math.sqrt(x * x + y * y + z * z) or 1.0
    return (x / l, y / l, z / l)


def channel_byte_size(fmt, dim):
    # Handle Endfield custom packed dimensions: 49 (0x31), 36 (0x24), 20 (0x14)
    if dim == 49 and fmt == 0:
        return 4
    if dim == 36 and fmt == 3:
        return 4
    if dim == 20 and fmt == 6:
        return 4
    count = dim & 0xF
    sizes = {0: 4, 1: 2, 2: 1, 3: 1, 4: 2, 5: 2, 6: 1, 7: 1, 8: 2, 9: 2, 10: 4, 11: 4}
    return count * sizes.get(fmt, 4)


def unpack_unity_mesh(mesh_obj):
    """Extract positions, normals, uv0, uv1, colors, bone_indices, bone_weights, indices, submeshes, bindposes."""
    vd = mesh_obj.m_VertexData
    nv = vd.m_VertexCount
    raw = bytes(vd.m_DataSize)
    chans = vd.m_Channels

    # Compute stream strides & offsets (Unity 2019+: 16-byte aligned between streams)
    max_stream = max((c.stream for c in chans if c.dimension > 0), default=0)
    strides = [0] * (max_stream + 1)
    for c in chans:
        if c.dimension > 0:
            end = c.offset + channel_byte_size(c.format, c.dimension)
            if end > strides[c.stream]:
                strides[c.stream] = end

    stream_offsets = [0] * (max_stream + 1)
    off = 0
    for s in range(max_stream + 1):
        stream_offsets[s] = off
        off += nv * strides[s]
        off = (off + 15) & ~15

    def get_chan(idx):
        if idx < len(chans) and chans[idx].dimension > 0:
            return chans[idx]
        return None

    c_pos = get_chan(0)
    c_nrm = get_chan(1)
    c_uv0 = get_chan(4)
    c_uv1 = get_chan(5)
    c_col = get_chan(6)
    c_bw = get_chan(12)
    c_bi = get_chan(13)

    positions = []
    normals = []
    uv0 = []
    uv1 = []
    colors = []
    bone_weights = []
    bone_indices = []

    for i in range(nv):
        # Position (Unity -> glTF: negate X)
        p_off = stream_offsets[c_pos.stream] + i * strides[c_pos.stream] + c_pos.offset
        px, py, pz = struct.unpack_from("<3f", raw, p_off)
        positions.append((-px, py, pz))

        # Normal (Unity -> glTF: negate X)
        if c_nrm:
            n_off = stream_offsets[c_nrm.stream] + i * strides[c_nrm.stream] + c_nrm.offset
            if c_nrm.dimension == 49 and c_nrm.format == 0:
                u = struct.unpack_from("<I", raw, n_off)[0]
                nx, ny, nz = dec_oct_sn10(u)
            else:
                nx, ny, nz = struct.unpack_from("<3f", raw, n_off)
                l = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / l, ny / l, nz / l
            normals.append((-nx, ny, nz))
        else:
            normals.append((0.0, 1.0, 0.0))

        # UV0 (flip V for glTF top-left texture convention when tex.flipY=false)
        if c_uv0:
            u_off = stream_offsets[c_uv0.stream] + i * strides[c_uv0.stream] + c_uv0.offset
            if c_uv0.format == 1:
                u, v = struct.unpack_from("<2e", raw, u_off)
            else:
                u, v = struct.unpack_from("<2f", raw, u_off)
            uv0.append((float(u), 1.0 - float(v)))

        # UV1
        if c_uv1:
            u_off = stream_offsets[c_uv1.stream] + i * strides[c_uv1.stream] + c_uv1.offset
            if c_uv1.format == 1:
                u, v = struct.unpack_from("<2e", raw, u_off)
            else:
                u, v = struct.unpack_from("<2f", raw, u_off)
            uv1.append((float(u), 1.0 - float(v)))

        # Vertex Color
        if c_col:
            col_off = stream_offsets[c_col.stream] + i * strides[c_col.stream] + c_col.offset
            if c_col.format == 0:
                colors.append(struct.unpack_from("<4f", raw, col_off))
            else:
                r, g, b, a = struct.unpack_from("<4B", raw, col_off)
                colors.append((r / 255.0, g / 255.0, b / 255.0, a / 255.0))

        # Bone weights & indices
        if c_bw and c_bi:
            w_off = stream_offsets[c_bw.stream] + i * strides[c_bw.stream] + c_bw.offset
            i_off = stream_offsets[c_bi.stream] + i * strides[c_bi.stream] + c_bi.offset
            if c_bw.format == 0:
                w0, w1, w2, w3 = struct.unpack_from("<4f", raw, w_off)
            else:
                w0, w1, w2, w3 = (x / 65535.0 for x in struct.unpack_from("<4H", raw, w_off))
            if c_bi.format == 10 or c_bi.format == 11:
                b0, b1, b2, b3 = struct.unpack_from("<4I", raw, i_off)
            elif c_bi.format in (8, 9):
                b0, b1, b2, b3 = struct.unpack_from("<4H", raw, i_off)
            else:
                b0, b1, b2, b3 = struct.unpack_from("<4B", raw, i_off)
            s = w0 + w1 + w2 + w3
            if s > 1e-6:
                bone_weights.append((w0 / s, w1 / s, w2 / s, w3 / s))
            else:
                bone_weights.append((1.0, 0.0, 0.0, 0.0))
            bone_indices.append((int(b0), int(b1), int(b2), int(b3)))
        elif c_bi:
            i_off = stream_offsets[c_bi.stream] + i * strides[c_bi.stream] + c_bi.offset
            if c_bi.dimension == 20 and c_bi.format == 6:
                b0, b1, b2, b3 = struct.unpack_from("<4B", raw, i_off)
                # single-bone index stored in byte 0 or uint32
                idx_val = struct.unpack_from("<I", raw, i_off)[0]
                if idx_val > 255 and b0 < 256:
                    idx_val = b0
                bone_indices.append((int(idx_val), 0, 0, 0))
            else:
                b0 = struct.unpack_from("<I", raw, i_off)[0]
                bone_indices.append((int(b0), 0, 0, 0))
            bone_weights.append((1.0, 0.0, 0.0, 0.0))

    # Index buffer (flip winding i0, i2, i1 for X reflection!)
    ib_raw = bytes(mesh_obj.m_IndexBuffer)
    if mesh_obj.m_IndexFormat == 0:
        all_idx = struct.unpack(f"<{len(ib_raw) // 2}H", ib_raw)
        bytes_per_idx = 2
    else:
        all_idx = struct.unpack(f"<{len(ib_raw) // 4}I", ib_raw)
        bytes_per_idx = 4

    submeshes = []
    for sm in mesh_obj.m_SubMeshes:
        first_idx = sm.firstByte // bytes_per_idx
        cnt = sm.indexCount
        tri = list(all_idx[first_idx : first_idx + cnt])
        flipped = []
        for k in range(0, len(tri), 3):
            flipped.extend((tri[k], tri[k + 2], tri[k + 1]))
        submeshes.append(flipped)

    # Bindposes: Unity row-major Matrix4x4 -> glTF column-major Matrix4x4 with S_x = diag(-1,1,1,1) on both sides
    bindposes = []
    for bp in mesh_obj.m_BindPose:
        mat_col = []
        for c in range(4):
            for r in range(4):
                val = float(getattr(bp, f"e{r}{c}"))
                if (r == 0) ^ (c == 0):
                    val = -val
                mat_col.append(val)
        bindposes.append(mat_col)

    return {
        "positions": positions,
        "normals": normals,
        "uv0": uv0,
        "uv1": uv1,
        "colors": colors,
        "bone_weights": bone_weights,
        "bone_indices": bone_indices,
        "submeshes": submeshes,
        "bindposes": bindposes,
    }


def main():
    cfg = json.loads(Path(r"D:\Mywork\终末地特效解包\配置.json").read_text("utf-8"))
    game = Game(Path(cfg["game"]))
    manifest = game.manifest()

    target = [
        a for a in manifest.scan()
        if a.path.lower() == "assets/beyond/dynamicassets/gameplay/prefabs/uimodels/chr_0036_jsspsi_uimodel.prefab"
    ][0]
    print("Loading prefab + dependencies...")
    env = load_with_deps(manifest, game, target.bundle)

    # 1. Index all Transforms & GameObjects by (assets_file.name, path_id)
    tr_by_key = {}
    go_by_key = {}
    smr_by_tr_key = {}
    root_tr_key = None

    for obj in env.objects:
        key = (obj.assets_file.name, obj.path_id)
        if obj.type.name == "Transform":
            tr = obj.read()
            tr_by_key[key] = tr
            go_key = (tr.m_GameObject.deref().assets_file.name, tr.m_GameObject.deref().path_id)
            go = tr.m_GameObject.read()
            go_by_key[key] = go
            if not tr.m_Father.path_id and go.m_Name == "chr_0036_jsspsi_uimodel":
                root_tr_key = key
        elif obj.type.name == "SkinnedMeshRenderer":
            smr = obj.read()
            go = smr.m_GameObject.read()
            for comp in go.m_Components:
                co = comp.deref()
                if co.type.name == "Transform":
                    smr_by_tr_key[(co.assets_file.name, co.path_id)] = (smr, go)
                    break

    assert root_tr_key is not None, "Root Transform chr_0036_jsspsi_uimodel not found!"

    def pptr_key(pptr):
        if not pptr or not pptr.path_id:
            return None
        d = pptr.deref()
        return (d.assets_file.name, d.path_id)

    # Collect full tree under root_tr_key (BFS/DFS order)
    ordered_tr_keys = []
    tr_to_node_idx = {}

    def walk(tk):
        if tk in tr_to_node_idx or tk not in tr_by_key:
            return
        idx = len(ordered_tr_keys)
        tr_to_node_idx[tk] = idx
        ordered_tr_keys.append(tk)
        tr = tr_by_key[tk]
        for ch in tr.m_Children:
            ck = pptr_key(ch)
            if ck:
                walk(ck)

    walk(root_tr_key)
    print(f"Total prefab hierarchy nodes: {len(ordered_tr_keys)}")

    # Build glTF nodes (Unity LH -> glTF RH: (-x, y, z) and (qx, -qy, -qz, qw))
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

    # 2. Export all referenced textures and gather material metadata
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
            return mat_idx_by_key[mkey], gltf_materials[mat_idx_by_key[mkey]]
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
                    img.save(TEX_DIR / f"{tname}.png")
                    exported_tex[tname] = f"/textures/native/{tname}.png"
                    tex_sizes[tname] = [img.width, img.height]
                    tex_srgb[tname] = bool(int(getattr(td, "m_ColorSpace", 1)) == 1)
                    ts = getattr(td, "m_TextureSettings", None)
                    tex_wraps[tname] = [int(getattr(ts, "m_WrapU", 0)), int(getattr(ts, "m_WrapV", 0))] if ts else [0, 0]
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

        # Infer shader family cleanly from material name + keywords + properties
        if mname.startswith("M_fx_"):
            shader_type = "HGRP/CharacterNPR_VFX"
        elif mname in ("M_hairshadow_common_01", "M_eyewhiteshadow_common_01", "M_eyeshadow_common_03"):
            shader_type = "HGRP/DecalShadow"
        elif "face" in mname or "body" in mname:
            shader_type = "HGRP/CharacterNPR_Skin"
        elif "hair" in mname:
            shader_type = "HGRP/CharacterNPR_Hair"
        elif "iris" in mname or "brow" in mname:
            shader_type = "HGRP/CharacterNPR_Eye"
        else:
            shader_type = "HGRP/CharacterNPR"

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

    # 3. Binary buffer builder for glTF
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

    # Export all 16 active SkinnedMeshRenderers (preserve exact order)
    active_smr_nodes = []
    for tk in ordered_tr_keys:
        if tk not in smr_by_tr_key:
            continue
        smr, go = smr_by_tr_key[tk]
        if not (go.m_IsActive and smr.m_Enabled):
            continue
        # Only LOD0 active meshes
        if "_lod0" not in go.m_Name.lower():
            continue
        m = smr.m_Mesh.read()
        unpacked = unpack_unity_mesh(m)
        nv = len(unpacked["positions"])
        node_idx = tr_to_node_idx[tk]

        # Build primitives per submesh (skip _depthonly duplicate material submeshes)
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
            # Pack positions
            pos_flat = [c for p in unpacked["positions"] for c in p]
            mins = [min(p[k] for p in unpacked["positions"]) for k in range(3)]
            maxs = [max(p[k] for p in unpacked["positions"]) for k in range(3)]
            attrs["POSITION"] = add_bv_acc(
                struct.pack(f"<{len(pos_flat)}f", *pos_flat), 34962, 5126, "VEC3", nv, mins, maxs
            )
            # Pack normals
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

            # Indices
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

        # Handle Unity multi-pass materials (when m_Materials has more entries than m_SubMeshes)
        if len(smr.m_Materials) > len(unpacked["submeshes"]) and primitives:
            base_prim = primitives[-1]
            extra_mats = []
            for extra_mp in smr.m_Materials[len(unpacked["submeshes"]):]:
                if not extra_mp.path_id:
                    continue
                e_idx, e_def = ensure_material(extra_mp)
                if e_def["name"].endswith("_depthonly"):
                    continue
                if e_def["name"] == "M_actor_jsspsi_hairt_01":
                    # Stencil/bangs pass handled directly by renderer's eyesThroughHair pass
                    extra_mats.append(e_idx)
                else:
                    # Multi-pass VFX/decal layer (e.g. M_fx_actor_jsspsi_cloth_05_01, M_eyeshadow_common_03)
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

        # Skin joints & inverseBindMatrices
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
        active_smr_nodes.append((go.m_Name, nv, len(joint_indices), [gltf_materials[p["material"]]["name"] for p in primitives]))

    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)

    gltf_json = {
        "asset": {"version": "2.0", "generator": "jsspsi-studio native Unity exporter"},
        "scene": 0,
        "scenes": [{"name": "chr_0036_jsspsi_uimodel", "nodes": [0]}],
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

    MODEL_OUT.write_bytes(bytes(glb))
    print(f"\nExported GLB: {MODEL_OUT} ({len(glb):,} bytes)")
    print(f"Active meshes exported: {len(active_smr_nodes)}")
    for nm, nv, jb, mn in active_smr_nodes:
        print(f"  {nm}: verts={nv}, joints={jb}, mats={mn}")

    # 4. Save native_manifest.json
    MANIFEST_OUT.write_text(
        json.dumps({"maps": exported_tex, "sizes": tex_sizes, "srgb": tex_srgb, "wrap": tex_wraps}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Saved {MANIFEST_OUT} ({len(exported_tex)} textures)")

    # 5. Export cleaned MagicaBoneCloth physics + 13 capsule colliders (with Unity -> glTF (-x, y, z) coords!)
    def deref_tr_name(pptr_dict, af):
        if not isinstance(pptr_dict, dict) or not pptr_dict.get("m_PathID"):
            return None
        o = PPtr(m_FileID=pptr_dict["m_FileID"], m_PathID=pptr_dict["m_PathID"], assetsfile=af).deref()
        return o.read().m_GameObject.read().m_Name

    colliders_out = {}
    cloths_out = []
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        mb = obj.read()
        sc = mb.m_Script.read() if mb.m_Script.path_id else None
        sname = sc.m_ClassName if sc else ""
        if sname == "MagicaCapsuleCollider":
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
            # Axis 0=X, 1=Y, 2=Z. Under X reflection, center.x negates; capsule half-extent along axis stays symmetric around center!
            colliders_out[str(obj.path_id)] = {
                "name": go.m_Name,
                "bone": parent_name,
                "center": [-float(c.get("x", 0)), float(c.get("y", 0)), float(c.get("z", 0))],
                "axis": int(d.get("axis", 0)),
                "length": float(d.get("length", 0.05)),
                "startRadius": float(d.get("startRadius", 0.04)),
                "endRadius": float(d.get("endRadius", 0.04)),
                "enabled": bool(d.get("m_Enabled", 1)),
            }
        elif sname == "MagicaBoneCloth":
            d = obj.parse_as_dict()
            go = mb.m_GameObject.read()
            cd_pptr = d.get("clothData")
            cd = PPtr(m_FileID=cd_pptr["m_FileID"], m_PathID=cd_pptr["m_PathID"], assetsfile=obj.assets_file).deref().parse_as_dict() if cd_pptr and cd_pptr.get("m_PathID") else {}
            use_tr = [deref_tr_name(p, obj.assets_file) for p in d.get("useTransformList", [])]
            ct = d.get("clothTarget", {})
            roots = [deref_tr_name(p, obj.assets_file) for p in ct.get("rootList", [])] if isinstance(ct, dict) else []
            cp = d.get("clothParams", {})
            col_ids = [str(c.get("m_PathID")) for c in d.get("teamData", {}).get("colliderList", []) if c.get("m_PathID")]

            # Build explicit bone chains from cd.parentList + cd.rootList + use_tr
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

    PHYSICS_OUT.write_text(
        json.dumps({"colliders": colliders_out, "cloths": cloths_out}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Saved {PHYSICS_OUT} ({len(colliders_out)} colliders, {len(cloths_out)} cloth systems)")


if __name__ == "__main__":
    main()
