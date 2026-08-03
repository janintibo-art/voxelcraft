#!/usr/bin/env python3
"""Prépare les personnages Meshy pour VoxelCraft.

Pour chaque personnage :
  1. part du modèle (maillage + squelette + texture) ;
  2. récupère les animations livrées (Walking, Running) ;
  3. SYNTHÉTISE celles qui manquent (Idle, Jump, Fall, Mine, Swim) en
     recombinant des poses réelles du rig — pas d'axes devinés, donc pas de
     membre qui part à l'envers ;
  4. neutralise le déplacement de la racine (le moteur gère la position) ;
  5. réduit la texture et écrit un .glb unique par personnage.

Usage : python3 tools/build_characters.py [dossier_source] [dossier_sortie]
"""
import io
import json
import os
import re
import struct
import sys

import numpy as np

GLTF_JSON = 0x4E4F534A
GLTF_BIN = 0x004E4942
CTYPE = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
CSIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}

TEX_SIZE = 1024        # côté maximal de la texture
TEX_QUALITY = 88


# --------------------------------------------------------------------------
# Lecture / écriture glb
# --------------------------------------------------------------------------
def read_glb(path):
    data = open(path, "rb").read()
    pos, js, binary = 12, None, b""
    while pos < len(data):
        clen, ctype = struct.unpack("<II", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + clen]
        if ctype == GLTF_JSON:
            js = json.loads(chunk)
        elif ctype == GLTF_BIN:
            binary = chunk
        pos += 8 + clen
    return js, binary


def write_glb(path, js, binary):
    jb = json.dumps(js, separators=(",", ":")).encode("utf-8")
    jb += b" " * ((4 - len(jb) % 4) % 4)
    binary += b"\0" * ((4 - len(binary) % 4) % 4)
    total = 12 + 8 + len(jb) + 8 + len(binary)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(jb), GLTF_JSON)); f.write(jb)
        f.write(struct.pack("<II", len(binary), GLTF_BIN)); f.write(binary)


def acc_read(js, binary, idx):
    a = js["accessors"][idx]
    bv = js["bufferViews"][a["bufferView"]]
    n = NCOMP[a["type"]]
    dt = np.dtype(CTYPE[a["componentType"]])
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride")
    if stride and stride != n * CSIZE[a["componentType"]]:
        rows = [np.frombuffer(binary, dt, n, off + i * stride) for i in range(a["count"])]
        return np.array(rows)
    return np.frombuffer(binary, dt, a["count"] * n, off).reshape(a["count"], n)


# --------------------------------------------------------------------------
# Quaternions (x, y, z, w) — convention glTF
# --------------------------------------------------------------------------
def q_norm(q):
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def q_mul(a, b):
    ax, ay, az, aw = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    bx, by, bz, bw = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz], axis=-1)


def q_conj(q):
    return np.stack([-q[..., 0], -q[..., 1], -q[..., 2], q[..., 3]], axis=-1)


def q_slerp(a, b, t):
    a, b = q_norm(np.asarray(a, float)), q_norm(np.asarray(b, float))
    d = float(np.dot(a, b))
    if d < 0:
        b, d = -b, -d
    if d > 0.9995:
        return q_norm(a + t * (b - a))
    th0 = np.arccos(np.clip(d, -1, 1))
    th = th0 * t
    s = np.sin(th0)
    return a * (np.sin(th0 - th) / s) + b * (np.sin(th) / s)


def q_mean(vs):
    """Moyenne d'une série de quaternions proches (signes réalignés)."""
    ref = vs[0].astype(float).copy()
    acc = np.zeros(4)
    for q in vs.astype(float):
        acc += -q if np.dot(q, ref) < 0 else q
    return q_norm(acc)


def q_axis(axis, angle):
    axis = np.asarray(axis, float)
    axis = axis / np.linalg.norm(axis)
    s = np.sin(angle / 2)
    return np.array([axis[0] * s, axis[1] * s, axis[2] * s, np.cos(angle / 2)])


def q_to_mat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


# --------------------------------------------------------------------------
# Extraction des pistes d'animation
# --------------------------------------------------------------------------
def extract_tracks(js, binary, anim_name_contains):
    """{ (nom_os, chemin) : (temps, valeurs) } pour la première animation trouvée."""
    for a in js.get("animations", []):
        if anim_name_contains.lower() not in a.get("name", "").lower():
            continue
        names = {i: n.get("name") for i, n in enumerate(js["nodes"])}
        out = {}
        for ch in a["channels"]:
            s = a["samplers"][ch["sampler"]]
            key = (names[ch["target"]["node"]], ch["target"]["path"])
            out[key] = (acc_read(js, binary, s["input"]).ravel().astype(float),
                        acc_read(js, binary, s["output"]).astype(float))
        return out
    return None


def resample(track, n):
    """Rééchantillonne une piste sur n images régulières (slerp pour les rotations)."""
    t, v = track
    span = t[-1] - t[0] if len(t) > 1 else 1.0
    times = t[0] + np.linspace(0, span, n, endpoint=False)
    if v.shape[1] == 4:
        out = np.zeros((n, 4))
        for i, ti in enumerate(times):
            k = np.searchsorted(t, ti) - 1
            k = max(0, min(k, len(t) - 2))
            f = (ti - t[k]) / max(1e-6, t[k + 1] - t[k])
            out[i] = q_slerp(v[k], v[k + 1], float(np.clip(f, 0, 1)))
        return out
    return np.stack([np.interp(times, t, v[:, c]) for c in range(v.shape[1])], axis=1)


# --------------------------------------------------------------------------
# Cinématique directe : sert à repérer les poses (main haute, genou plié...)
# --------------------------------------------------------------------------
def build_hierarchy(js):
    parent = {}
    for i, n in enumerate(js["nodes"]):
        for c in n.get("children", []):
            parent[c] = i
    return parent


def fk_position(js, parent, rest, pose_rot, pose_trans, node_idx):
    """Position monde d'un os pour une pose donnée (rotations par nom d'os)."""
    names = {i: n.get("name") for i, n in enumerate(js["nodes"])}
    chain = []
    k = node_idx
    while k is not None:
        chain.append(k)
        k = parent.get(k)
    chain.reverse()
    pos = np.zeros(3)
    rot = np.array([0, 0, 0, 1.0])
    for k in chain:
        nm = names[k]
        t = np.array(pose_trans.get(nm, rest[k]["t"]), float)
        q = np.array(pose_rot.get(nm, rest[k]["r"]), float)
        pos = pos + q_to_mat(rot) @ t
        rot = q_norm(q_mul(rot, q))
    return pos


# --------------------------------------------------------------------------
# Synthèse des animations
# --------------------------------------------------------------------------
BONES_ARM_R = ["RightShoulder", "RightArm", "RightForeArm", "RightHand"]
BONES_ARM_L = ["LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand"]
BONES_LEG_R = ["RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
BONES_LEG_L = ["LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase"]
BONES_SPINE = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head"]


def synthesize(js, walk, run, bones, rest, parent, node_by_name):
    """Renvoie {nom_animation: {(os, chemin): tableau}} pour les mouvements
    absents du fichier d'origine."""
    NW = 32
    W = {b: resample(walk[(b, "rotation")], NW) for b in bones if (b, "rotation") in walk}
    R = {b: resample(run[(b, "rotation")], NW) for b in bones if (b, "rotation") in run}
    base = {b: q_mean(W[b]) for b in W}          # pose debout : moyenne du cycle
    hips_t = walk[("Hips", "translation")][1]
    hips_base = hips_t.mean(axis=0)

    # Repérage de poses remarquables dans la course
    pose_rot = lambda src, i: {b: src[b][i] for b in src}
    hand_y, knee_bend = [], []
    for i in range(NW):
        pr = pose_rot(R, i)
        hand_y.append(fk_position(js, parent, rest, pr, {}, node_by_name["RightHand"])[1])
        knee_bend.append(-fk_position(js, parent, rest, pr, {}, node_by_name["RightToeBase"])[1])
    i_hand_hi = int(np.argmax(hand_y))           # bras droit levé
    i_hand_lo = int(np.argmin(hand_y))           # bras droit bas
    i_knee = int(np.argmax(knee_bend))           # genou droit replié

    def blend(dst, src_pose, k):
        return {b: q_slerp(dst[b], src_pose[b], k) for b in dst}

    def ground(tracks, n):
        """Recale la hauteur du bassin pour que le pied le plus bas du cycle
        effleure le sol : sans ça, une pose accroupie enfonce les jambes."""
        key = ("Hips", "translation")
        if key not in tracks:
            return tracks
        lowest = 1e9
        for i in range(n):
            rot = {b: tracks[(b, "rotation")][i] for b in base if (b, "rotation") in tracks}
            tr = {"Hips": tracks[key][i]}
            for toe in ("LeftToeBase", "RightToeBase", "LeftFoot", "RightFoot"):
                if toe in node_by_name:
                    lowest = min(lowest, fk_position(js, parent, rest, rot, tr,
                                                     node_by_name[toe])[1])
        if lowest < 1e8:
            tracks[key] = tracks[key] + np.array([0.0, -lowest, 0.0])
        return tracks

    def mirror_pose(src, i, j):
        """Pose composite : côté droit à l'image i, côté gauche à l'image j."""
        p = dict(base)
        for b in BONES_ARM_R + BONES_LEG_R:
            if b in src: p[b] = src[b][i]
        for b in BONES_ARM_L + BONES_LEG_L:
            if b in src: p[b] = src[b][j]
        return p

    out = {}

    # --- Idle : micro-oscillations autour de la pose debout ------------------
    n = 48
    idle = {}
    for b in base:
        seq = np.zeros((n, 4))
        for i in range(n):
            ph = (np.sin(2 * np.pi * i / n) + 1) / 2
            amp = 0.10 if b in BONES_SPINE else 0.055
            seq[i] = q_slerp(base[b], W[b][int(ph * (NW - 1))], amp)
        idle[(b, "rotation")] = seq
    breath = hips_base.copy()
    idle[("Hips", "translation")] = np.stack(
        [breath + [0, 0.5 * np.sin(2 * np.pi * i / n), 0] for i in range(n)])
    out["Idle"] = (ground(idle, n), 3.2, True)

    # --- Jump : jambes repliées, bras levés ---------------------------------
    n = 12
    jump_pose = mirror_pose(R, i_knee, i_knee)
    jump_pose = blend(jump_pose, mirror_pose(R, i_hand_hi, i_hand_hi), 0.5)
    jmp = {}
    for b in base:
        seq = np.zeros((n, 4))
        for i in range(n):
            k = np.sin(np.pi * min(1.0, i / (n - 1) * 1.2)) * 0.85
            seq[i] = q_slerp(base[b], jump_pose[b], k)
        jmp[(b, "rotation")] = seq
    jmp[("Hips", "translation")] = np.stack(
        [hips_base + [0, 2.5 * np.sin(np.pi * i / (n - 1)), 0] for i in range(n)])
    out["Jump"] = (ground(jmp, n), 0.5, False)

    # --- Fall : bras écartés, jambes fléchies, flottement --------------------
    n = 24
    fall_pose = blend(base, mirror_pose(R, i_hand_hi, i_hand_hi), 0.62)
    fll = {}
    for b in base:
        seq = np.zeros((n, 4))
        for i in range(n):
            w = 0.55 + 0.12 * np.sin(2 * np.pi * i / n)
            seq[i] = q_slerp(base[b], fall_pose[b], w)
        fll[(b, "rotation")] = seq
    fll[("Hips", "translation")] = np.stack([hips_base for _ in range(n)])
    out["Fall"] = (ground(fll, n), 1.0, True)

    # --- Mine : coup de bras droit, du haut vers l'avant --------------------
    n = 16
    up = {b: R[b][i_hand_hi] for b in R if b in BONES_ARM_R}
    down = {b: R[b][i_hand_lo] for b in R if b in BONES_ARM_R}
    mine = {}
    for b in base:
        seq = np.zeros((n, 4))
        for i in range(n):
            u = i / (n - 1)
            if b in up:
                # armement rapide puis frappe : 0 -> haut -> bas -> repos
                if u < 0.3:
                    q = q_slerp(base[b], up[b], (u / 0.3) * 1.15)
                elif u < 0.62:
                    q = q_slerp(up[b], down[b], (u - 0.3) / 0.32)
                else:
                    q = q_slerp(down[b], base[b], (u - 0.62) / 0.38)
                seq[i] = q
            elif b in BONES_SPINE:
                lean = 0.16 * np.sin(np.pi * min(1.0, u / 0.7))
                seq[i] = q_slerp(base[b], W[b][int(0.25 * NW)], lean)
            else:
                seq[i] = base[b]
        mine[(b, "rotation")] = seq
    mine[("Hips", "translation")] = np.stack([hips_base for _ in range(n)])
    out["Mine"] = (ground(mine, n), 0.6, False)

    # --- Swim : corps basculé à l'horizontale, brasse lente ------------------
    n = 40
    tilt = q_axis([1, 0, 0], -np.deg2rad(72))     # bascule appliquée en repère parent
    swim = {}
    for b in base:
        seq = np.zeros((n, 4))
        for i in range(n):
            ph = int((i / n) * (NW - 1))
            q = q_slerp(base[b], W[b][ph], 0.75 if b not in BONES_SPINE else 0.25)
            if b == "Hips":
                q = q_norm(q_mul(tilt, q))
            seq[i] = q
        swim[(b, "rotation")] = seq
    swim[("Hips", "translation")] = np.stack(
        [hips_base + [0, -22 + 1.5 * np.sin(2 * np.pi * i / n), 0] for i in range(n)])
    out["Swim"] = (swim, 2.0, True)

    return out


def strip_root_motion(track_trans):
    """Supprime la dérive horizontale : le moteur déplace le personnage."""
    v = track_trans.copy()
    if len(v) > 1:
        for c in (0, 2):
            ramp = np.linspace(v[0, c], v[-1, c], len(v))
            v[:, c] = v[:, c] - ramp + v[:, c].mean()
    return v


# --------------------------------------------------------------------------
# Assemblage du fichier final
# --------------------------------------------------------------------------
def shrink_texture(js, views):
    try:
        from PIL import Image
    except ImportError:
        print("    (Pillow absent : texture inchangée)")
        return
    for img in js.get("images", []):
        if "bufferView" not in img:
            continue
        bv = img["bufferView"]
        before = len(views[bv])
        im = Image.open(io.BytesIO(views[bv])).convert("RGB")
        if max(im.size) > TEX_SIZE:
            r = TEX_SIZE / max(im.size)
            im = im.resize((max(1, int(im.width * r)), max(1, int(im.height * r))),
                           Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=TEX_QUALITY, optimize=True)
        views[bv] = buf.getvalue()
        img["mimeType"] = "image/jpeg"
        print(f"    texture {before / 1048576:.1f} Mo -> {len(views[bv]) / 1048576:.2f} Mo")


def bind_pose_bounds(js):
    """Emprise verticale du modèle au repos, telle qu'elle sera rendue.

    Pour un maillage habillé par un squelette, la transformation du nœud est
    ignorée au rendu (les matrices d'os la remplacent) : ses positions brutes
    donnent donc directement la taille finale. Pour un maillage ordinaire, il
    faut composer la hiérarchie.
    """
    skinned = {i for i, n in enumerate(js["nodes"]) if "skin" in n and "mesh" in n}
    lo, hi = 1e9, -1e9

    def mesh_span(mi):
        a, b = 1e9, -1e9
        for pr in js["meshes"][mi]["primitives"]:
            acc = js["accessors"][pr["attributes"]["POSITION"]]
            a = min(a, acc["min"][1]); b = max(b, acc["max"][1])
        return a, b

    for i in skinned:
        a, b = mesh_span(js["nodes"][i]["mesh"])
        lo, hi = min(lo, a), max(hi, b)
    if lo < 1e8:
        return lo, hi

    parent = build_hierarchy(js)

    for i, n in enumerate(js["nodes"]):
        if "mesh" not in n:
            continue
        a, b = mesh_span(n["mesh"])
        s, y = 1.0, 0.0
        k = i
        while k is not None:
            nd = js["nodes"][k]
            sc = nd.get("scale", [1, 1, 1])[1]
            y = y * sc + nd.get("translation", [0, 0, 0])[1]
            s *= sc
            k = parent.get(k)
        lo, hi = min(lo, y + a * s), max(hi, y + b * s)
    return (lo, hi) if lo < 1e8 else (0.0, 1.0)


def normalize_height(js, target=1.8):
    """Insère un nœud racine qui met le modèle à la bonne taille et pose ses
    pieds à l'origine. Mesurer au chargement dans le moteur donne des résultats
    faux sur un modèle à squelette : on fige donc l'échelle dans le fichier."""
    lo, hi = bind_pose_bounds(js)
    h = hi - lo
    if h <= 1e-4:
        return 1.0, h
    k = target / h
    scene = js["scenes"][js.get("scene", 0)]
    js["nodes"].append({
        "name": "VoxelCraftRoot",
        "scale": [k, k, k],
        "translation": [0, -lo * k, 0],
        "children": list(scene["nodes"])
    })
    scene["nodes"] = [len(js["nodes"]) - 1]
    return k, h


def build(character_path, anims_path, out_path):
    js, binary = read_glb(character_path)
    ajs, abin = read_glb(anims_path)

    node_by_name = {n.get("name"): i for i, n in enumerate(js["nodes"])}
    parent = build_hierarchy(js)
    rest = {i: {"t": n.get("translation", [0, 0, 0]),
                "r": n.get("rotation", [0, 0, 0, 1])} for i, n in enumerate(js["nodes"])}

    walk = extract_tracks(ajs, abin, "walk")
    run = extract_tracks(ajs, abin, "run")
    if not walk or not run:
        raise SystemExit("Walking / Running introuvables dans " + anims_path)

    bones = sorted({k[0] for k in walk if k[1] == "rotation"} & set(node_by_name))
    made = synthesize(js, walk, run, bones, rest, parent, node_by_name)

    # Animations livrées, nettoyées de leur dérive
    def pack(src, dur):
        out = {}
        for (bone, path), (t, v) in src.items():
            if path == "scale" or bone not in node_by_name:
                continue
            if path == "translation" and bone != "Hips":
                continue
            n = max(8, len(t))
            arr = resample((t, v), n)
            if path == "translation":
                arr = strip_root_motion(arr)
            out[(bone, path)] = arr
        return out, dur, True

    animations = {
        "Walk": pack(walk, float(walk[("Hips", "rotation")][0][-1])),
        "Run": pack(run, float(run[("Hips", "rotation")][0][-1])),
    }
    animations.update(made)

    # --- Reconstruction du binaire ---
    views = []
    for bv in js["bufferViews"]:
        o = bv.get("byteOffset", 0)
        views.append(bytearray(binary[o:o + bv["byteLength"]]))
    shrink_texture(js, views)

    js["animations"] = []
    for name, (tracks, dur, loop) in animations.items():
        samplers, channels = [], []
        for (bone, path), arr in tracks.items():
            n = len(arr)
            times = np.linspace(0, dur, n, endpoint=False).astype("<f4")
            vals = np.asarray(arr, dtype="<f4")
            if path == "rotation":
                vals = q_norm(vals.astype(float)).astype("<f4")
            # boucle parfaite : on referme sur la première image
            if loop:
                times = np.append(times, dur).astype("<f4")
                vals = np.vstack([vals, vals[0:1]]).astype("<f4")

            views.append(bytearray(times.tobytes()))
            js["bufferViews"].append({"buffer": 0, "byteOffset": 0,
                                      "byteLength": len(views[-1])})
            js["accessors"].append({"bufferView": len(views) - 1, "componentType": 5126,
                                    "count": len(times), "type": "SCALAR",
                                    "min": [float(times.min())], "max": [float(times.max())]})
            i_in = len(js["accessors"]) - 1

            views.append(bytearray(vals.tobytes()))
            js["bufferViews"].append({"buffer": 0, "byteOffset": 0,
                                      "byteLength": len(views[-1])})
            js["accessors"].append({"bufferView": len(views) - 1, "componentType": 5126,
                                    "count": len(vals),
                                    "type": "VEC4" if path == "rotation" else "VEC3"})
            i_out = len(js["accessors"]) - 1

            samplers.append({"input": i_in, "output": i_out, "interpolation": "LINEAR"})
            channels.append({"sampler": len(samplers) - 1,
                             "target": {"node": node_by_name[bone], "path": path}})
        js["animations"].append({"name": name, "samplers": samplers, "channels": channels})

    # Réécriture compacte, alignée sur 4 octets
    blob = bytearray()
    for i, bv in enumerate(js["bufferViews"]):
        while len(blob) % 4:
            blob.append(0)
        bv["byteOffset"] = len(blob)
        bv["byteLength"] = len(views[i])
        bv.pop("byteStride", None) if bv.get("byteStride") is None else None
        blob += views[i]
    js["buffers"] = [{"byteLength": len(blob)}]

    # Le rendu Meshy est en émissif plein : on l'atténue pour que le
    # personnage réagisse à la lumière de la scène.
    for m in js.get("materials", []):
        if "emissiveFactor" in m:
            m["emissiveFactor"] = [0.35, 0.35, 0.35]

    k, h = normalize_height(js)
    print(f"    taille {h:.3f} -> 1.800 (x{k:.3f})")

    write_glb(out_path, js, bytes(blob))
    return js


def _ascii(ch):
    """Lettre latine de base correspondant à un caractère accentué."""
    import unicodedata
    d = unicodedata.normalize("NFD", ch)
    return "".join(c for c in d if not unicodedata.combining(c))


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "characters_src"
    dst = sys.argv[2] if len(sys.argv) > 2 else "www/assets/models"
    if not os.path.isdir(src):
        print("Dossier source absent :", src)
        return 0
    os.makedirs(dst, exist_ok=True)

    pairs = {}
    for root, _, files in os.walk(src):
        for f in files:
            if not f.endswith(".glb"):
                continue
            key = os.path.basename(root)
            pairs.setdefault(key, {})
            if "Character_output" in f:
                pairs[key]["model"] = os.path.join(root, f)
            elif "Animations" in f:
                pairs[key]["anims"] = os.path.join(root, f)

    for key, p in sorted(pairs.items()):
        if "model" not in p or "anims" not in p:
            continue
        # Les exports encodent les accents façon « T#U00e9l » : on nettoie
        # pour obtenir un nom de fichier utilisable tel quel dans une URL.
        slug = key.replace("Meshy_AI_", "").replace("_biped", "").lower()
        # Translittération des accents encodés, plutôt que suppression :
        # « docteur_t#U00e9l#U00e9phone » doit donner « docteur_telephone ».
        slug = re.sub(r"#u([0-9a-f]{4})",
                      lambda m: _ascii(chr(int(m.group(1), 16))), slug)
        slug = re.sub(r"[^a-z0-9]+", "_", slug).strip("_")
        out = os.path.join(dst, slug + ".glb")
        print(f"  {slug}")
        js = build(p["model"], p["anims"], out)
        size = os.path.getsize(out) / 1048576
        print(f"    {len(js['animations'])} animations : "
              f"{', '.join(a['name'] for a in js['animations'])}")
        print(f"    -> {out} ({size:.2f} Mo)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
