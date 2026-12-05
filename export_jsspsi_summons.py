"""Export Arknights: Endfield Jsspsi Q, W, R & Ayao Summon GLB models with embedded PNG textures
and decoded Unity/ACL animations for Jsspsi Studio WebGL runtime.

Strictly READ-ONLY on Endfield_Data. Writes only under:
  D:\\Mywork\\study-pcg\\jsspsi-studio\\assets\\models\\
    - jsspsi_inklong.glb     (W/R summon: ultimate_skill_inklong01 + ACL clips 'combo', 'ult')
    - jsspsi_ayao.glb        (Basic/Q spirit: ayao_postmodel + 7 real clips)
    - jsspsi_inkphantom.glb  (Q summon: wpn_misc_0092 + born/idle/dead/hurt clips)
"""
from __future__ import annotations

import ctypes
import io
import json
import math
import struct
import sys
import zlib
from pathlib import Path

ENDFIELD_TOOL_DIR = Path(r"D:\Mywork\终末地特效解包")
STUDIO_DIR = Path(__file__).resolve().parent
ACL_DLL_PATH = STUDIO_DIR / "scratch" / "acl_decoder" / "acl_decode.dll"
sys.path.insert(0, str(ENDFIELD_TOOL_DIR))
sys.path.insert(0, str(STUDIO_DIR))

from PIL import Image, ImageChops
import UnityPy
from UnityPy.classes.PPtr import PPtr

import game_files
from decode_endfield_vfs import decode_bundle
from export_native_uimodel import unpack_unity_mesh

GAME_DIR = Path(r"D:\Program Files\Hypergryph Launcher\games\Arknights Endfield\Endfield_Data")
MODELS_DIR = STUDIO_DIR / "assets" / "models"


def load_acl_dll():
    """Load the compiled Endfield ACL QVVF decompression DLL."""
    dll = ctypes.CDLL(str(ACL_DLL_PATH))
    dll.acl_decode_qvvf.argtypes = [
        ctypes.c_char_p,
        ctypes.c_uint32,
        ctypes.POINTER(ctypes.c_float),
        ctypes.c_uint32,
        ctypes.POINTER(ctypes.c_float),
    ]
    dll.acl_decode_qvvf.restype = ctypes.c_int
    return dll


def load_bundle_env(game, manifest, bidx: int) -> UnityPy.Environment:
    """Load a bundle and its manifest dependencies into a UnityPy Environment."""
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


def pptr_key(pptr) -> tuple[str, int] | None:
    """Resolve a Unity PPtr to a stable (assets_file_name, path_id) key."""
    if not pptr or not getattr(pptr, "path_id", 0):
        return None
    d = pptr.deref()
    return (d.assets_file.name, d.path_id)


def deref_tex_obj(mat_obj, tex_env_entry):
    """Dereference a Texture2D from a Unity material m_TexEnvs entry."""
    tp = tex_env_entry.get("m_Texture") or {}
    pid = tp.get("m_PathID", 0)
    if not pid:
        return None
    try:
        to = PPtr(m_FileID=tp.get("m_FileID", 0), m_PathID=pid, assetsfile=mat_obj.assets_file).deref()
        if to and to.type.name == "Texture2D":
            return to
    except Exception:
        return None
    return None


def resize_pil(img: Image.Image, max_dim: int) -> Image.Image:
    """Downscale huge textures so summon GLBs load quickly in WebGL."""
    w, h = img.size
    if max(w, h) <= max_dim:
        return img
    scale = max_dim / float(max(w, h))
    return img.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.Resampling.LANCZOS)


def normalize_hdr_tint(cols: dict, fallback=(1.0, 0.9, 0.35, 1.0)) -> list[float]:
    """Combine _TintColor and HDR _BlendTint with smooth tone compression."""
    tc = cols.get("_TintColor") or cols.get("_BaseColor") or cols.get("_Color")
    bt = cols.get("_BlendTint")
    r = float(tc.get("r", fallback[0])) if tc else fallback[0]
    g = float(tc.get("g", fallback[1])) if tc else fallback[1]
    b = float(tc.get("b", fallback[2])) if tc else fallback[2]
    a = float(tc.get("a", fallback[3])) if tc else fallback[3]
    if bt:
        r *= max(0.0, float(bt.get("r", 1.0)))
        g *= max(0.0, float(bt.get("g", 1.0)))
        b *= max(0.0, float(bt.get("b", 1.0)))
    peak = max(r, g, b)
    if peak > 1.0:
        scale = 1.0 / (1.0 + (peak - 1.0) * 0.65)
        r, g, b = r * scale, g * scale, b * scale
        # Normalize up slightly so HDR highlights stay luminous
        p2 = max(r, g, b)
        if p2 > 1.0:
            r, g, b = r / p2, g / p2, b / p2
    return [min(1.0, max(0.0, r)), min(1.0, max(0.0, g)), min(1.0, max(0.0, b)), min(1.0, max(0.0, a))]


def derive_vfx_alpha_png(
    main_obj,
    tint_rgba: list[float],
    mask_obj=None,
    blend_obj=None,
    max_dim: int = 1024,
) -> bytes:
    """Compose VFX _MainTex + optional _MaskTex + _BlendTex palette into an RGBA PNG."""
    img = resize_pil(main_obj.read().image.convert("RGBA"), max_dim)
    _, _, _, a_ext = img.getextrema()
    r, g, b, a = img.split()
    alpha_ch = img.convert("L") if a_ext[0] >= 250 else a

    if mask_obj is not None:
        m_img = mask_obj.read().image.convert("RGBA").resize(img.size, Image.Resampling.BILINEAR)
        m_a_ext = m_img.getextrema()[3]
        m_ch = m_img.convert("L") if m_a_ext[0] >= 250 else m_img.split()[3]
        alpha_ch = ImageChops.multiply(alpha_ch, m_ch)

    if blend_obj is not None and "color_jsspsi" in (blend_obj.peek_name() or "").lower():
        b_img = blend_obj.read().image.convert("RGBA").resize(img.size, Image.Resampling.BILINEAR)
        br, bg, bb, _ = b_img.split()
        r = ImageChops.multiply(r, br)
        g = ImageChops.multiply(g, bg)
        b = ImageChops.multiply(b, bb)

    tr, tg, tb, ta = tint_rgba
    out = Image.merge("RGBA", (
        r.point([min(255, int(round(i * tr))) for i in range(256)]),
        g.point([min(255, int(round(i * tg))) for i in range(256)]),
        b.point([min(255, int(round(i * tb))) for i in range(256)]),
        alpha_ch.point([min(255, int(round(i * ta))) for i in range(256)]),
    ))
    buf = io.BytesIO()
    out.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def encode_tex_png(tex_obj, force_opaque: bool = False, max_dim: int = 1024) -> bytes:
    """Encode a Unity Texture2D as an embedded PNG byte buffer."""
    img = resize_pil(tex_obj.read().image.convert("RGBA"), max_dim)
    if force_opaque:
        r, g, b, _ = img.split()
        img = Image.merge("RGBA", (r, g, b, Image.new("L", img.size, 255)))
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


class GlbBuilder:
    """Minimal self-contained glTF 2.0 binary (GLB) builder with embedded PNG textures."""

    def __init__(self, scene_name: str):
        self.scene_name = scene_name
        self.bin_buf = bytearray()
        self.buffer_views: list[dict] = []
        self.accessors: list[dict] = []
        self.images: list[dict] = []
        self.samplers: list[dict] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
        self.textures: list[dict] = []
        self.materials: list[dict] = []
        self.meshes: list[dict] = []
        self.skins: list[dict] = []
        self.nodes: list[dict] = []
        self.animations: list[dict] = []
        self._tex_cache: dict[tuple, int] = {}

    def _pad4(self) -> None:
        while len(self.bin_buf) % 4 != 0:
            self.bin_buf.append(0)

    def add_bv_acc(
        self,
        raw_bytes: bytes,
        target: int | None,
        comp_type: int,
        acc_type: str,
        count: int,
        min_v: list[float] | None = None,
        max_v: list[float] | None = None,
    ) -> int:
        self._pad4()
        offset = len(self.bin_buf)
        self.bin_buf.extend(raw_bytes)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            bv["target"] = target
        bv_idx = len(self.buffer_views)
        self.buffer_views.append(bv)
        acc = {"bufferView": bv_idx, "componentType": comp_type, "count": count, "type": acc_type}
        if min_v is not None:
            acc["min"] = min_v
        if max_v is not None:
            acc["max"] = max_v
        acc_idx = len(self.accessors)
        self.accessors.append(acc)
        return acc_idx

    def add_png_texture(self, cache_key: tuple, png_bytes: bytes) -> int:
        if cache_key in self._tex_cache:
            return self._tex_cache[cache_key]
        self._pad4()
        offset = len(self.bin_buf)
        self.bin_buf.extend(png_bytes)
        bv_idx = len(self.buffer_views)
        self.buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(png_bytes)})
        img_idx = len(self.images)
        self.images.append({"bufferView": bv_idx, "mimeType": "image/png"})
        tex_idx = len(self.textures)
        self.textures.append({"sampler": 0, "source": img_idx})
        self._tex_cache[cache_key] = tex_idx
        return tex_idx

    def pack_smr(self, smr, go, tr_to_node_idx: dict, mat_resolver, node_idx: int) -> tuple[int, list[str]]:
        """Pack a Unity SkinnedMeshRenderer into glTF mesh + skin and attach to node_idx."""
        m = smr.m_Mesh.read()
        unpacked = unpack_unity_mesh(m)
        nv = len(unpacked["positions"])
        primitives = []

        for si, tri_list in enumerate(unpacked["submeshes"]):
            if not tri_list:
                continue
            mat_p = smr.m_Materials[si] if si < len(smr.m_Materials) else None
            mat_idx = mat_resolver(mat_p)
            mat_name = self.materials[mat_idx]["name"]
            if mat_name.endswith("_depthonly"):
                continue

            attrs = {}
            pos_flat = [c for p in unpacked["positions"] for c in p]
            mins = [min(p[k] for p in unpacked["positions"]) for k in range(3)]
            maxs = [max(p[k] for p in unpacked["positions"]) for k in range(3)]
            attrs["POSITION"] = self.add_bv_acc(
                struct.pack(f"<{len(pos_flat)}f", *pos_flat), 34962, 5126, "VEC3", nv, mins, maxs
            )
            nrm_flat = [c for n in unpacked["normals"] for c in n]
            attrs["NORMAL"] = self.add_bv_acc(
                struct.pack(f"<{len(nrm_flat)}f", *nrm_flat), 34962, 5126, "VEC3", nv
            )
            if unpacked["uv0"]:
                uv0_flat = [c for u in unpacked["uv0"] for c in u]
                attrs["TEXCOORD_0"] = self.add_bv_acc(
                    struct.pack(f"<{len(uv0_flat)}f", *uv0_flat), 34962, 5126, "VEC2", nv
                )
            if unpacked["bone_indices"] and unpacked["bone_weights"]:
                max_j = max(max(bi) for bi in unpacked["bone_indices"])
                j_flat = [c for bi in unpacked["bone_indices"] for c in bi]
                if max_j < 256:
                    attrs["JOINTS_0"] = self.add_bv_acc(
                        struct.pack(f"<{len(j_flat)}B", *j_flat), 34962, 5121, "VEC4", nv
                    )
                else:
                    attrs["JOINTS_0"] = self.add_bv_acc(
                        struct.pack(f"<{len(j_flat)}H", *j_flat), 34962, 5123, "VEC4", nv
                    )
                w_flat = [c for bw in unpacked["bone_weights"] for c in bw]
                attrs["WEIGHTS_0"] = self.add_bv_acc(
                    struct.pack(f"<{len(w_flat)}f", *w_flat), 34962, 5126, "VEC4", nv
                )

            max_idx = max(tri_list)
            if max_idx < 65536:
                idx_acc = self.add_bv_acc(
                    struct.pack(f"<{len(tri_list)}H", *tri_list), 34963, 5123, "SCALAR", len(tri_list)
                )
            else:
                idx_acc = self.add_bv_acc(
                    struct.pack(f"<{len(tri_list)}I", *tri_list), 34963, 5125, "SCALAR", len(tri_list)
                )
            primitives.append({"attributes": attrs, "indices": idx_acc, "material": mat_idx, "mode": 4})

        if not primitives:
            return 0, []

        mesh_idx = len(self.meshes)
        self.meshes.append({"name": m.m_Name, "primitives": primitives})
        self.nodes[node_idx]["mesh"] = mesh_idx

        joint_indices = [tr_to_node_idx[pptr_key(bp)] for bp in smr.m_Bones]
        ibm_flat = [v for mat in unpacked["bindposes"] for v in mat]
        ibm_acc = self.add_bv_acc(
            struct.pack(f"<{len(ibm_flat)}f", *ibm_flat), None, 5126, "MAT4", len(unpacked["bindposes"])
        )
        skin_def = {"name": f"Skin_{go.m_Name}", "joints": joint_indices, "inverseBindMatrices": ibm_acc}
        rb_key = pptr_key(smr.m_RootBone)
        if rb_key in tr_to_node_idx:
            skin_def["skeleton"] = tr_to_node_idx[rb_key]
        skin_idx = len(self.skins)
        self.skins.append(skin_def)
        self.nodes[node_idx]["skin"] = skin_idx
        return nv, [self.materials[p["material"]]["name"] for p in primitives]

    def write(self, out_path: Path, root_nodes: list[int] | None = None) -> int:
        self._pad4()
        gltf_json: dict = {
            "asset": {"version": "2.0", "generator": "jsspsi-studio summon exporter"},
            "scene": 0,
            "scenes": [{"name": self.scene_name, "nodes": root_nodes if root_nodes is not None else [0]}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "skins": self.skins,
            "materials": self.materials,
            "buffers": [{"byteLength": len(self.bin_buf)}],
            "bufferViews": self.buffer_views,
            "accessors": self.accessors,
        }
        if self.images:
            gltf_json["images"] = self.images
            gltf_json["samplers"] = self.samplers
            gltf_json["textures"] = self.textures
        if self.animations:
            gltf_json["animations"] = self.animations

        json_bytes = json.dumps(gltf_json, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(self.bin_buf)
        glb = bytearray()
        glb.extend(struct.pack("<III", 0x46546C67, 2, total_len))
        glb.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        glb.extend(json_bytes)
        glb.extend(struct.pack("<II", len(self.bin_buf), 0x004E4942))
        glb.extend(self.bin_buf)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(bytes(glb))
        return len(glb)


def build_prefab_hierarchy(env, root_name: str, root_scale: float = 1.0):
    """Collect Transforms & active LOD0 SkinnedMeshRenderers under a prefab root."""
    tr_by_key = {}
    go_by_key = {}
    smr_by_tr_key = {}
    root_tr_key = None

    for obj in env.objects:
        key = (obj.assets_file.name, obj.path_id)
        if obj.type.name == "Transform":
            tr = obj.read()
            tr_by_key[key] = tr
            go = tr.m_GameObject.read()
            go_by_key[key] = go
            if not tr.m_Father.path_id and go.m_Name.lower() == root_name.lower():
                root_tr_key = key
        elif obj.type.name == "SkinnedMeshRenderer":
            smr = obj.read()
            go = smr.m_GameObject.read()
            for comp in go.m_Components:
                co = comp.deref()
                if co.type.name == "Transform":
                    smr_by_tr_key[(co.assets_file.name, co.path_id)] = (smr, go)
                    break

    if root_tr_key is None:
        raise RuntimeError(f"Root Transform '{root_name}' not found")

    ordered_tr_keys = []
    tr_to_node_idx = {}
    tr_rel_paths = {}

    def walk(tk, prefix=""):
        if tk in tr_to_node_idx or tk not in tr_by_key:
            return
        idx = len(ordered_tr_keys)
        tr_to_node_idx[tk] = idx
        ordered_tr_keys.append(tk)
        go = go_by_key[tk]
        rel = f"{prefix}/{go.m_Name}" if prefix else go.m_Name
        short_rel = rel.split("/", 1)[1] if "/" in rel else ""
        if short_rel:
            tr_rel_paths[zlib.crc32(short_rel.encode("utf-8")) & 0xFFFFFFFF] = idx
        tr = tr_by_key[tk]
        for ch in tr.m_Children:
            ck = pptr_key(ch)
            if ck:
                walk(ck, rel)

    walk(root_tr_key)

    gltf_nodes = []
    for idx, tk in enumerate(ordered_tr_keys):
        tr = tr_by_key[tk]
        go = go_by_key[tk]
        lp, lr, ls = tr.m_LocalPosition, tr.m_LocalRotation, tr.m_LocalScale
        children = []
        for ch in tr.m_Children:
            ck = pptr_key(ch)
            if ck in tr_to_node_idx:
                children.append(tr_to_node_idx[ck])
        s = root_scale if idx == 0 else 1.0
        node = {
            "name": go.m_Name,
            "translation": [-float(lp.x), float(lp.y), float(lp.z)],
            "rotation": [float(lr.x), -float(lr.y), -float(lr.z), float(lr.w)],
            "scale": [float(ls.x) * s, float(ls.y) * s, float(ls.z) * s],
        }
        if children:
            node["children"] = children
        gltf_nodes.append(node)

    return ordered_tr_keys, tr_to_node_idx, smr_by_tr_key, tr_rel_paths, gltf_nodes


def decode_streamed_clip_curves(sc: dict) -> list[list[tuple[float, tuple[float, float, float, float]]]]:
    """Decode Unity m_StreamedClip cubic Hermite polynomial segments per curve."""
    count = int(sc.get("curveCount") or 0)
    values = sc.get("data") or []
    keys = [[] for _ in range(count)]
    if count <= 0 or not values:
        return keys
    raw = struct.pack("<" + "I" * len(values), *values)
    pos = 0
    while pos < len(raw):
        t, length = struct.unpack_from("<fi", raw, pos)
        pos += 8
        for _ in range(length):
            idx, c0, c1, c2, c3 = struct.unpack_from("<i4f", raw, pos)
            pos += 20
            if 0 <= idx < count and t > -1e30 and math.isfinite(t):
                keys[idx].append((float(t), (c0, c1, c2, c3)))
    return keys


def eval_streamed_curve(samples: list[tuple[float, tuple[float, float, float, float]]], t: float) -> float:
    """Evaluate a decoded m_StreamedClip curve at time t."""
    if not samples:
        return 0.0
    if t <= samples[0][0]:
        return samples[0][1][3]
    if t >= samples[-1][0]:
        return samples[-1][1][3]
    lo = 0
    for i in range(len(samples) - 1):
        if samples[i][0] <= t < samples[i + 1][0]:
            lo = i
            break
    t0, (c0, c1, c2, c3) = samples[lo]
    dt = max(0.0, t - t0)
    return ((c0 * dt + c1) * dt + c2) * dt + c3


def decode_unity_clip_to_gltf(clip_dict: dict, short_name: str, tr_rel_paths: dict[int, int], glb: GlbBuilder) -> dict | None:
    """Decode a Unity AnimationClip (Streamed + ACLType=16 DenseClip + ConstantClip) into glTF."""
    mus = clip_dict.get("m_MuscleClip") or {}
    dur = float(mus.get("m_StopTime") or 0.0)
    cl = (mus.get("m_Clip") or {}).get("data") or {}
    sc = cl.get("m_StreamedClip") or {}
    dc = cl.get("m_DenseClip") or {}
    cc = (cl.get("m_ConstantClip") or {}).get("data") or []
    gb = (clip_dict.get("m_ClipBindingConstant") or {}).get("genericBindings") or []

    sc_count = int(sc.get("curveCount") or 0)
    dc_count = int(dc.get("m_CurveCount") or 0)
    total_curves = sc_count + dc_count + len(cc)
    expected = sum(4 if b.get("attribute") == 2 else 3 for b in gb)
    if total_curves != expected or dur <= 0.0:
        return None

    sc_keys = decode_streamed_clip_curves(sc)

    dc_frames = int(dc.get("m_FrameCount") or 0)
    dc_rate = float(dc.get("m_SampleRate") or 30.0)
    dc_begin = float(dc.get("m_BeginTime") or 0.0)
    dc_acl = int(dc.get("m_ACLType") or 0)
    pos_factor = float(dc.get("m_PositionFactor") or 1.0)
    scl_factor = float(dc.get("m_ScaleFactor") or 1.0)
    dc_samples = []
    if dc_count > 0 and dc_frames > 0:
        if dc_acl == 16:
            arr = bytes(dc.get("m_ACLArray") or [])
            stride = dc_count * 2
            for f in range(dc_frames):
                raw_u16 = struct.unpack_from(f"<{dc_count}H", arr, f * stride)
                dc_samples.append([(v / 65535.0) * 2.0 - 1.0 for v in raw_u16])
        else:
            flat = dc.get("m_SampleArray") or []
            for f in range(dc_frames):
                dc_samples.append(list(flat[f * dc_count : (f + 1) * dc_count]))

    fps = 30.0
    n_out = max(2, int(round(dur * fps)) + 1)
    times = [min(dur, i / fps) for i in range(n_out)]
    times[-1] = dur
    time_acc = glb.add_bv_acc(
        struct.pack(f"<{len(times)}f", *times), None, 5126, "SCALAR", len(times), [0.0], [dur]
    )

    channels = []
    samplers = []
    cursor = 0
    for b in gb:
        attr = int(b.get("attribute") or 0)
        dim = 4 if attr == 2 else 3
        node_idx = tr_rel_paths.get(int(b.get("path") or 0))
        c_indices = list(range(cursor, cursor + dim))
        cursor += dim
        if node_idx is None or attr not in (1, 2, 3):
            continue

        def eval_channel(c_idx: int, t: float, attr_id: int) -> float:
            if c_idx < sc_count:
                return eval_streamed_curve(sc_keys[c_idx], t)
            if c_idx < sc_count + dc_count:
                di = c_idx - sc_count
                ft = max(0.0, min(dc_frames - 1, (t - dc_begin) * dc_rate))
                f0 = int(math.floor(ft))
                f1 = min(dc_frames - 1, f0 + 1)
                a = ft - f0
                v = dc_samples[f0][di] * (1.0 - a) + dc_samples[f1][di] * a
                if dc_acl == 16:
                    if attr_id == 1:
                        v *= pos_factor
                    elif attr_id == 3:
                        v *= scl_factor
                return v
            return float(cc[c_idx - sc_count - dc_count])

        flat_vals = []
        prev_q = None
        for t in times:
            vals = [eval_channel(ci, t, attr) for ci in c_indices]
            if attr == 1:
                flat_vals.extend([-vals[0], vals[1], vals[2]])
            elif attr == 2:
                qx, qy, qz, qw = vals[0], -vals[1], -vals[2], vals[3]
                nrm = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) or 1.0
                qx, qy, qz, qw = qx / nrm, qy / nrm, qz / nrm, qw / nrm
                if prev_q is not None and (prev_q[0] * qx + prev_q[1] * qy + prev_q[2] * qz + prev_q[3] * qw) < 0.0:
                    qx, qy, qz, qw = -qx, -qy, -qz, -qw
                prev_q = (qx, qy, qz, qw)
                flat_vals.extend([qx, qy, qz, qw])
            else:
                flat_vals.extend(vals)

        path_name = {1: "translation", 2: "rotation", 3: "scale"}[attr]
        vtype = "VEC4" if attr == 2 else "VEC3"
        val_acc = glb.add_bv_acc(
            struct.pack(f"<{len(flat_vals)}f", *flat_vals), None, 5126, vtype, len(times)
        )
        s_idx = len(samplers)
        samplers.append({"input": time_acc, "interpolation": "LINEAR", "output": val_acc})
        channels.append({"sampler": s_idx, "target": {"node": node_idx, "path": path_name}})

    if not channels:
        return None
    return {"name": short_name, "channels": channels, "samplers": samplers}


def decode_acl_clip_to_gltf(dll, clip_dict: dict, short_name: str, tr_rel_paths: dict[int, int], glb: GlbBuilder) -> dict | None:
    """Decode an Endfield m_AclCompressedBuffer clip via acl_decode_qvvf into glTF T/R/S channels."""
    acl_buf = clip_dict.get("m_AclCompressedBuffer") or {}
    tb = bytes(acl_buf.get("TransformBufferData") or b"")
    n_tracks = int(acl_buf.get("OutputTrackCount") or 0)
    dur = float((clip_dict.get("m_MuscleClip") or {}).get("m_StopTime") or 0.0)
    gb = (clip_dict.get("m_ClipBindingConstant") or {}).get("genericBindings") or []
    # ACL OutputTrackCount tracks correspond 1-to-1 to attribute==2 (rotation) Transform bindings in order
    rot_paths = [int(b["path"]) for b in gb if b.get("typeID") == 4 and b.get("attribute") == 2]
    if len(rot_paths) != n_tracks:
        rot_paths = list(dict.fromkeys(int(b["path"]) for b in gb if b.get("typeID") == 4 and b.get("attribute") in (1, 2, 3)))
    if not tb or n_tracks <= 0 or dur <= 0.0 or len(rot_paths) != n_tracks:
        return None

    fps = 30.0
    n_frames = max(2, int(round(dur * fps)) + 1)
    times = [min(dur, i / fps) for i in range(n_frames)]
    times[-1] = dur
    times_c = (ctypes.c_float * n_frames)(*times)
    out_buf = (ctypes.c_float * (n_frames * n_tracks * 10))()
    rc = dll.acl_decode_qvvf(tb, len(tb), times_c, n_frames, out_buf)
    if rc != 0:
        raise RuntimeError(f"acl_decode_qvvf failed rc={rc} for {short_name}")

    time_acc = glb.add_bv_acc(
        struct.pack(f"<{n_frames}f", *times), None, 5126, "SCALAR", n_frames, [0.0], [dur]
    )

    channels = []
    samplers = []
    for ti, path_crc in enumerate(rot_paths):
        node_idx = tr_rel_paths.get(path_crc)
        if node_idx is None:
            continue
        pos_flat = []
        rot_flat = []
        scl_flat = []
        prev_q = None
        for fi in range(n_frames):
            base = (fi * n_tracks + ti) * 10
            qx, qy, qz, qw = out_buf[base], -out_buf[base + 1], -out_buf[base + 2], out_buf[base + 3]
            nrm = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) or 1.0
            qx, qy, qz, qw = qx / nrm, qy / nrm, qz / nrm, qw / nrm
            if prev_q is not None and (prev_q[0] * qx + prev_q[1] * qy + prev_q[2] * qz + prev_q[3] * qw) < 0.0:
                qx, qy, qz, qw = -qx, -qy, -qz, -qw
            prev_q = (qx, qy, qz, qw)
            rot_flat.extend([qx, qy, qz, qw])
            pos_flat.extend([-out_buf[base + 4], out_buf[base + 5], out_buf[base + 6]])
            scl_flat.extend([out_buf[base + 7], out_buf[base + 8], out_buf[base + 9]])

        for path_name, vtype, flat in (
            ("translation", "VEC3", pos_flat),
            ("rotation", "VEC4", rot_flat),
            ("scale", "VEC3", scl_flat),
        ):
            val_acc = glb.add_bv_acc(struct.pack(f"<{len(flat)}f", *flat), None, 5126, vtype, n_frames)
            s_idx = len(samplers)
            samplers.append({"input": time_acc, "interpolation": "LINEAR", "output": val_acc})
            channels.append({"sampler": s_idx, "target": {"node": node_idx, "path": path_name}})

    return {"name": short_name, "channels": channels, "samplers": samplers} if channels else None


def export_inklong(game, manifest, dll) -> dict:
    """Export player W & R Ink Dragon (ultimate_skill_inklong01_postmodel + ACL combo/ult clips)."""
    prefab_bidx = None
    ctrl_bidx = None
    for a in manifest.scan():
        pl = a.path.lower()
        if pl.endswith("abilityentity_chr_0036_jsspsi_ultimate_skill_inklong01_postmodel.prefab"):
            prefab_bidx = a.bundle
        elif pl.endswith("ac_abilityentity_jsspsi_inklong01.controller"):
            ctrl_bidx = a.bundle
        if prefab_bidx is not None and ctrl_bidx is not None:
            break
    if prefab_bidx is None or ctrl_bidx is None:
        raise RuntimeError("inklong01 prefab or controller not found")

    env = load_bundle_env(game, manifest, prefab_bidx)
    root_name = "abilityentity_chr_0036_jsspsi_ultimate_skill_inklong01_postmodel"
    _, tr_to_node_idx, smr_by_tr_key, tr_rel_paths, gltf_nodes = build_prefab_hierarchy(env, root_name, root_scale=1.0)

    glb = GlbBuilder("jsspsi_inklong")
    glb.nodes = gltf_nodes
    mat_cache: dict[tuple, int] = {}

    def resolve_mat(mp):
        mobj = mp.deref()
        mkey = (mobj.assets_file.name, mobj.path_id)
        if mkey in mat_cache:
            return mat_cache[mkey]
        td = mobj.read_typetree()
        mname = td.get("m_Name") or "Mat"
        rq = int(td.get("m_CustomRenderQueue") or 2000)
        cols = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_Colors") or [])}
        tex_envs = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_TexEnvs") or [])}

        pbr: dict = {"metallicFactor": 0.25, "roughnessFactor": 0.48}
        mat_def: dict = {"name": mname, "doubleSided": True}

        if rq < 3000:
            # Semi-translucent obsidian-olive & radiant gold Endfield ink spirit body
            base_obj = deref_tex_obj(mobj, tex_envs.get("_BaseMap") or {})
            is_cutout = rq >= 2400
            if base_obj is not None:
                png = encode_tex_png(base_obj, force_opaque=(not is_cutout), max_dim=1024)
                tidx = glb.add_png_texture(("long_b", base_obj.path_id, is_cutout), png)
                pbr["baseColorTexture"] = {"index": tidx}
            pbr["baseColorFactor"] = [0.55, 0.50, 0.34, 0.86]
            pbr["metallicFactor"] = 0.08
            pbr["roughnessFactor"] = 0.68
            mat_def["alphaMode"] = "BLEND"
            emis_obj = deref_tex_obj(mobj, tex_envs.get("_EmissionMap") or {})
            if emis_obj is not None:
                eidx = glb.add_png_texture(("long_e", emis_obj.path_id), encode_tex_png(emis_obj, force_opaque=True, max_dim=1024))
                mat_def["emissiveTexture"] = {"index": eidx}
            mat_def["emissiveFactor"] = [0.85, 0.72, 0.32]
            norm_obj = deref_tex_obj(mobj, tex_envs.get("_BumpMap") or {})
            if norm_obj is not None:
                nidx = glb.add_png_texture(("long_n", norm_obj.path_id), encode_tex_png(norm_obj, force_opaque=True, max_dim=1024))
                mat_def["normalTexture"] = {"index": nidx, "scale": 0.6}
        else:
            tint_rgba = normalize_hdr_tint(cols, (1.0, 0.9, 0.35, 1.0))
            tint_rgba[3] = min(1.0, max(0.45, tint_rgba[3] * 0.92))
            main_obj = deref_tex_obj(mobj, tex_envs.get("_MainTex") or {})
            mask_obj = deref_tex_obj(mobj, tex_envs.get("_MaskTex") or {})
            blend_obj = deref_tex_obj(mobj, tex_envs.get("_BlendTex") or {})
            if main_obj is not None:
                png = derive_vfx_alpha_png(main_obj, tint_rgba, mask_obj=mask_obj, blend_obj=blend_obj, max_dim=1024)
                tidx = glb.add_png_texture(("long_fx", main_obj.path_id, mname), png)
                pbr["baseColorTexture"] = {"index": tidx}
                mat_def["emissiveTexture"] = {"index": tidx}
                mat_def["emissiveFactor"] = [tint_rgba[0] * 0.95, tint_rgba[1] * 0.95, tint_rgba[2] * 0.95]
            else:
                pbr["baseColorFactor"] = tint_rgba
                mat_def["emissiveFactor"] = [tint_rgba[0] * 0.85, tint_rgba[1] * 0.85, tint_rgba[2] * 0.85]
            pbr["metallicFactor"] = 0.0
            pbr["roughnessFactor"] = 0.85
            mat_def["alphaMode"] = "BLEND"

        mat_def["pbrMetallicRoughness"] = pbr
        idx = len(glb.materials)
        glb.materials.append(mat_def)
        mat_cache[mkey] = idx
        return idx

    exported_meshes = []
    for tk, (smr, go) in smr_by_tr_key.items():
        if "_lod0" not in go.m_Name.lower() or not go.m_IsActive:
            continue
        nv, mn = glb.pack_smr(smr, go, tr_to_node_idx, resolve_mat, tr_to_node_idx[tk])
        if nv:
            exported_meshes.append((go.m_Name, nv, mn))

    clip_name_map = {
        "A_monster_inklong_jsspsi_combo_skill_01": "combo",
        "A_actor_jsspsi_battle_skill_ult_long01": "ult",
    }
    anim_names = []
    envc = load_bundle_env(game, manifest, ctrl_bidx)
    for o in envc.objects:
        if o.type.name == "AnimatorController":
            ct = o.read_typetree()
            for cp in ct.get("m_AnimationClips") or []:
                co = PPtr(m_FileID=cp["m_FileID"], m_PathID=cp["m_PathID"], assetsfile=o.assets_file).deref()
                if not co:
                    continue
                clip_d = co.read_typetree()
                cname = clip_d.get("m_Name") or ""
                short = clip_name_map.get(cname, cname)
                anim = decode_acl_clip_to_gltf(dll, clip_d, short, tr_rel_paths, glb)
                if anim:
                    glb.animations.append(anim)
                    anim_names.append((short, round(float(clip_d["m_MuscleClip"]["m_StopTime"]), 3)))
            break

    out_path = MODELS_DIR / "jsspsi_inklong.glb"
    nbytes = glb.write(out_path)
    return {"file": str(out_path), "bytes": nbytes, "meshes": exported_meshes, "animations": anim_names}


def export_ayao(game, manifest) -> dict:
    """Export Ayao Ink-Biter companion (ayao_postmodel + 7 real DenseClip/Streamed animations)."""
    prefab_bidx = None
    ctrl_bidx = None
    for a in manifest.scan():
        pl = a.path.lower()
        if pl.endswith("abilityentity_chr_0036_jsspsi_ayao_postmodel.prefab"):
            prefab_bidx = a.bundle
        elif pl.endswith("ac_abilityentity_jsspsi_ayao.controller"):
            ctrl_bidx = a.bundle
        if prefab_bidx is not None and ctrl_bidx is not None:
            break
    if prefab_bidx is None or ctrl_bidx is None:
        raise RuntimeError("ayao prefab or controller not found")

    env = load_bundle_env(game, manifest, prefab_bidx)
    root_name = "abilityentity_chr_0036_jsspsi_ayao_postmodel"
    _, tr_to_node_idx, smr_by_tr_key, tr_rel_paths, gltf_nodes = build_prefab_hierarchy(env, root_name, root_scale=1.0)

    glb = GlbBuilder("jsspsi_ayao")
    glb.nodes = gltf_nodes
    mat_cache: dict[tuple, int] = {}

    def resolve_mat(mp):
        mobj = mp.deref()
        mkey = (mobj.assets_file.name, mobj.path_id)
        if mkey in mat_cache:
            return mat_cache[mkey]
        td = mobj.read_typetree()
        mname = td.get("m_Name") or "Mat"
        rq = int(td.get("m_CustomRenderQueue") or 2000)
        tex_envs = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_TexEnvs") or [])}
        pbr: dict = {"metallicFactor": 0.25, "roughnessFactor": 0.45, "baseColorFactor": [1.0, 1.0, 1.0, 1.0]}
        mat_def: dict = {"name": mname, "doubleSided": True}

        base_obj = deref_tex_obj(mobj, tex_envs.get("_BaseMap") or {})
        if base_obj is not None:
            png = encode_tex_png(base_obj, force_opaque=True, max_dim=1024)
            tidx = glb.add_png_texture(("ayao_b", base_obj.path_id), png)
            pbr["baseColorTexture"] = {"index": tidx}
        norm_obj = deref_tex_obj(mobj, tex_envs.get("_BumpMap") or {})
        if norm_obj is not None:
            nidx = glb.add_png_texture(("ayao_n", norm_obj.path_id), encode_tex_png(norm_obj, force_opaque=True, max_dim=1024))
            mat_def["normalTexture"] = {"index": nidx, "scale": 0.6}
        emis_obj = deref_tex_obj(mobj, tex_envs.get("_EmissionMap") or {})
        if emis_obj is not None:
            eidx = glb.add_png_texture(("ayao_e", emis_obj.path_id), encode_tex_png(emis_obj, force_opaque=True, max_dim=1024))
            mat_def["emissiveTexture"] = {"index": eidx}
            mat_def["emissiveFactor"] = [0.35, 0.95, 0.85]
        elif rq >= 3000:
            mat_def["emissiveFactor"] = [0.22, 0.78, 0.72]
        else:
            mat_def["emissiveFactor"] = [0.12, 0.28, 0.26]

        mat_def["pbrMetallicRoughness"] = pbr
        idx = len(glb.materials)
        glb.materials.append(mat_def)
        mat_cache[mkey] = idx
        return idx

    exported_meshes = []
    for tk, (smr, go) in smr_by_tr_key.items():
        if "_lod0" not in go.m_Name.lower() or not go.m_IsActive:
            continue
        nv, mn = glb.pack_smr(smr, go, tr_to_node_idx, resolve_mat, tr_to_node_idx[tk])
        if nv:
            exported_meshes.append((go.m_Name, nv, mn))

    anim_names = []
    envc = load_bundle_env(game, manifest, ctrl_bidx)
    for o in envc.objects:
        if o.type.name == "AnimatorController":
            ct = o.read_typetree()
            for cp in ct.get("m_AnimationClips") or []:
                co = PPtr(m_FileID=cp["m_FileID"], m_PathID=cp["m_PathID"], assetsfile=o.assets_file).deref()
                if not co:
                    continue
                clip_d = co.read_typetree()
                cname = clip_d.get("m_Name") or ""
                short = cname.replace("A_item_effect_inkbiter_", "")
                anim = decode_unity_clip_to_gltf(clip_d, short, tr_rel_paths, glb)
                if anim:
                    glb.animations.append(anim)
                    anim_names.append((short, round(float(clip_d["m_MuscleClip"]["m_StopTime"]), 3)))
            break

    out_path = MODELS_DIR / "jsspsi_ayao.glb"
    nbytes = glb.write(out_path)
    return {"file": str(out_path), "bytes": nbytes, "meshes": exported_meshes, "animations": anim_names}


def export_inkphantom(game, manifest) -> dict:
    """Export Q summon (abilityentity_chr_0036_jsspsi_wpn_misc_0092_postmodel + clips)."""
    prefab_bidx = None
    ctrl_bidx = None
    for a in manifest.scan():
        pl = a.path.lower()
        if pl.endswith("abilityentity_chr_0036_jsspsi_wpn_misc_0092_postmodel.prefab"):
            prefab_bidx = a.bundle
        elif pl.endswith("ac_abilityentity_jsspsi_inkphantom.controller"):
            ctrl_bidx = a.bundle
        if prefab_bidx is not None and ctrl_bidx is not None:
            break
    if prefab_bidx is None:
        raise RuntimeError("wpn_misc_0092_postmodel.prefab not found")

    env = load_bundle_env(game, manifest, prefab_bidx)
    root_name = "abilityentity_chr_0036_jsspsi_wpn_misc_0092_postmodel"
    _, tr_to_node_idx, smr_by_tr_key, tr_rel_paths, gltf_nodes = build_prefab_hierarchy(env, root_name, root_scale=1.15)

    glb = GlbBuilder("jsspsi_inkphantom")
    glb.nodes = gltf_nodes
    mat_cache: dict[tuple, int] = {}

    def resolve_mat(mp):
        mobj = mp.deref()
        mkey = (mobj.assets_file.name, mobj.path_id)
        if mkey in mat_cache:
            return mat_cache[mkey]
        td = mobj.read_typetree()
        mname = td.get("m_Name") or "Mat"
        cols = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_Colors") or [])}
        tex_envs = {k: v for k, v in (td.get("m_SavedProperties", {}).get("m_TexEnvs") or [])}

        tint = cols.get("_TintColor")
        pbr: dict = {"metallicFactor": 0.25, "roughnessFactor": 0.42}
        mat_def: dict = {"name": mname, "doubleSided": True}

        base_tex_obj = deref_tex_obj(mobj, tex_envs.get("_BaseColorMap") or {})
        if base_tex_obj is not None:
            tidx = glb.add_png_texture(("phantom", base_tex_obj.path_id), encode_tex_png(base_tex_obj, force_opaque=True, max_dim=1024))
            pbr["baseColorTexture"] = {"index": tidx}
            pbr["baseColorFactor"] = [0.85, 1.0, 0.94, 1.0]
            mat_def["emissiveTexture"] = {"index": tidx}
            mat_def["emissiveFactor"] = [0.18, 0.78, 0.72]
        elif tint is not None:
            r, g, b = float(tint.get("r", 0.0)), float(tint.get("g", 1.0)), float(tint.get("b", 0.89))
            pbr["baseColorFactor"] = [r, g, b, 1.0]
            mat_def["emissiveFactor"] = [r * 0.95, g * 0.95, b * 0.95]
        else:
            pbr["baseColorFactor"] = [0.12, 0.85, 0.78, 1.0]
            mat_def["emissiveFactor"] = [0.15, 0.72, 0.68]

        norm_tex_obj = deref_tex_obj(mobj, tex_envs.get("_NormalMap") or {})
        if norm_tex_obj is not None:
            nidx = glb.add_png_texture(("phantom_n", norm_tex_obj.path_id), encode_tex_png(norm_tex_obj, force_opaque=True, max_dim=1024))
            mat_def["normalTexture"] = {"index": nidx, "scale": 0.7}

        mat_def["pbrMetallicRoughness"] = pbr
        idx = len(glb.materials)
        glb.materials.append(mat_def)
        mat_cache[mkey] = idx
        return idx

    exported_meshes = []
    for tk, (smr, go) in smr_by_tr_key.items():
        if "_lod0" not in go.m_Name.lower() or not go.m_IsActive:
            continue
        nv, mn = glb.pack_smr(smr, go, tr_to_node_idx, resolve_mat, tr_to_node_idx[tk])
        exported_meshes.append((go.m_Name, nv, mn))

    anim_names = []
    if ctrl_bidx is not None:
        envc = load_bundle_env(game, manifest, ctrl_bidx)
        for o in envc.objects:
            if o.type.name == "AnimatorController":
                ct = o.read_typetree()
                for cp in ct.get("m_AnimationClips") or []:
                    co = PPtr(m_FileID=cp["m_FileID"], m_PathID=cp["m_PathID"], assetsfile=o.assets_file).deref()
                    if not co:
                        continue
                    clip_d = co.read_typetree()
                    cname = clip_d.get("m_Name") or ""
                    short = cname.rsplit("_battle_normal_skill_", 1)[-1] if "_battle_normal_skill_" in cname else cname
                    anim = decode_unity_clip_to_gltf(clip_d, short, tr_rel_paths, glb)
                    if anim:
                        glb.animations.append(anim)
                        anim_names.append((short, round(float(clip_d["m_MuscleClip"]["m_StopTime"]), 3)))
                break

    out_path = MODELS_DIR / "jsspsi_inkphantom.glb"
    nbytes = glb.write(out_path)
    return {"file": str(out_path), "bytes": nbytes, "meshes": exported_meshes, "animations": anim_names}


def main() -> int:
    dll = load_acl_dll()
    game = game_files.Game(GAME_DIR)
    manifest = game.manifest()

    res_w = export_inklong(game, manifest, dll)
    print(f"Exported W/R Ink Dragon: {res_w['file']} ({res_w['bytes']:,} bytes)")
    print("  meshes:", [m[0] for m in res_w["meshes"]])
    print("  animations:", res_w["animations"])

    res_a = export_ayao(game, manifest)
    print(f"Exported Ayao companion: {res_a['file']} ({res_a['bytes']:,} bytes)")
    print("  meshes:", [m[0] for m in res_a["meshes"]])
    print("  animations:", res_a["animations"])

    res_q = export_inkphantom(game, manifest)
    print(f"Exported Q summon: {res_q['file']} ({res_q['bytes']:,} bytes)")
    print("  meshes:", res_q["meshes"])
    print("  animations:", res_q["animations"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
