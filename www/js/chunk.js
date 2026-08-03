// Un chunk = 16 x 64 x 16 blocs.
// Rendu : (1) seules les faces au contact de l'air/eau/verre sont maillées,
//         (2) chaque face reçoit une luminosité selon son orientation,
//         (3) chaque sommet reçoit une occlusion ambiante (AO) calculée sur ses
//             3 blocs voisins — c'est ce qui donne le relief et les coins sombres.
const CHUNK = { SIZE: 16, HEIGHT: 64 };

// --- Éclairage calculé au maillage (aucun coût à l'affichage) --------------
// Deux sources : la lumière du ciel (diffuse, plus forte vers le haut) et un
// soleil directionnel qui donne un côté clair et un côté sombre à chaque
// volume. Les faces au soleil tirent vers le chaud, les faces à l'ombre vers
// le bleu du ciel : c'est ce décalage de teinte qui crée le relief.
const SUN_DIR = (() => {
  const v = [0.58, 0.78, 0.34], n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
})();

function faceTint(n) {
  const sky = 0.55 + 0.09 * n[1];                                  // lumière du ciel
  const sun = 0.34 * Math.max(0, n[0] * SUN_DIR[0] + n[1] * SUN_DIR[1] + n[2] * SUN_DIR[2]);
  return [
    sky * 0.98 + sun * 1.18,   // rouge : dominant sur les faces au soleil
    sky * 1.00 + sun * 1.00,
    sky * 1.10 + sun * 0.72    // bleu : dominant sur les faces à l'ombre
  ];
}

// 4 niveaux d'occlusion ambiante (0 = coin fermé, 3 = dégagé)
const AO_LEVELS = [0.42, 0.62, 0.81, 1.0];

// Luminosité minimale d'un bloc totalement enfoui : assez sombre pour qu'une
// grotte se distingue, assez clair pour qu'on y voie encore.
const SKY_FLOOR = 0.30;

// Chaque direction : normale n, tangentes u/v, coin d'origine o, index de tuile
const DIRS = [
  { n: [0, 1, 0],  o: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], f: 0 },
  { n: [0, -1, 0], o: [0, 0, 0], u: [0, 0, 1], v: [1, 0, 0], f: 2 },
  { n: [1, 0, 0],  o: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], f: 1 },
  { n: [-1, 0, 0], o: [0, 0, 1], u: [0, 0, -1], v: [0, 1, 0], f: 1 },
  { n: [0, 0, 1],  o: [1, 0, 1], u: [-1, 0, 0], v: [0, 1, 0], f: 1 },
  { n: [0, 0, -1], o: [0, 0, 0], u: [1, 0, 0],  v: [0, 1, 0], f: 1 }
];

// Index de l'axe porteur de chaque vecteur (0=X, 1=Y, 2=Z)
const axisOf = v => v[0] !== 0 ? 0 : (v[1] !== 0 ? 1 : 2);
for (const d of DIRS) {
  d.axis = axisOf(d.n);
  d.uAxis = axisOf(d.u);
  d.vAxis = axisOf(d.v);
}

// Une face interne est-elle entièrement couverte par une autre boîte du même
// bloc ? Évite les cloisons invisibles au milieu d'un escalier.
function coveredBy(boxes, box, d, face) {
  const A = d.axis, U = d.uAxis, V = d.vAxis;
  for (const o of boxes) {
    if (o === box) continue;
    const touches = d.n[A] > 0 ? Math.abs(o[A] - face) < 1e-6
                               : Math.abs(o[A + 3] - face) < 1e-6;
    if (!touches) continue;
    if (o[U] <= box[U] + 1e-6 && o[U + 3] >= box[U + 3] - 1e-6 &&
        o[V] <= box[V] + 1e-6 && o[V + 3] >= box[V + 3] - 1e-6) return true;
  }
  return false;
}

// Teintes normalisées : la face la plus exposée atteint exactement 1
(() => {
  const tints = DIRS.map(d => faceTint(d.n));
  const peak = Math.max(...tints.map(t => Math.max(...t)));
  DIRS.forEach((d, i) => { d.t = tints[i].map(v => v / peak); });
})();

// Propagation de la lumière des torches.
//
// Le calcul se fait sur une zone débordant du chunk de PAD blocs, car une
// torche posée juste au-delà de la frontière éclaire quand même l'intérieur.
// La lumière décroît d'un cran par bloc traversé et ne franchit pas un bloc
// opaque : contrairement à une simple distance, un mur fait bien de l'ombre.
const LIGHT_PAD = 10;
const LIGHT_W = CHUNK.SIZE + LIGHT_PAD * 2;
const LIGHT_MAX = 15;

// Tampon réutilisé d'un chunk à l'autre : l'allouer à chaque maillage
// coûterait plus cher que la propagation elle-même.
const _lightBuf = new Uint8Array(LIGHT_W * CHUNK.HEIGHT * LIGHT_W);
const _lightQueue = new Int32Array(LIGHT_W * CHUNK.HEIGHT * LIGHT_W);

function lightIndex(x, y, z) {
  return (x + LIGHT_PAD) + (z + LIGHT_PAD) * LIGHT_W + y * LIGHT_W * LIGHT_W;
}

// Renvoie le tampon rempli, indexé en coordonnées locales au chunk
// (de -LIGHT_PAD à CHUNK.SIZE + LIGHT_PAD).
function computeLight(sources, gb) {
  _lightBuf.fill(0);
  let head = 0, tail = 0;

  for (const s of sources) {
    const [lx, ly, lz, level] = s;
    if (lx < -LIGHT_PAD || lx >= CHUNK.SIZE + LIGHT_PAD ||
        lz < -LIGHT_PAD || lz >= CHUNK.SIZE + LIGHT_PAD ||
        ly < 0 || ly >= CHUNK.HEIGHT) continue;
    const i = lightIndex(lx, ly, lz);
    if (_lightBuf[i] >= level) continue;
    _lightBuf[i] = level;
    _lightQueue[tail++] = i;
  }

  const N = LIGHT_W, LAYER = LIGHT_W * LIGHT_W;
  while (head < tail) {
    const i = _lightQueue[head++];
    const lvl = _lightBuf[i];
    if (lvl <= 1) continue;
    const y = Math.floor(i / LAYER);
    const rem = i - y * LAYER;
    const z = Math.floor(rem / N) - LIGHT_PAD;
    const x = (rem % N) - LIGHT_PAD;

    for (const d of LIGHT_DIRS) {
      const nx = x + d[0], ny = y + d[1], nz = z + d[2];
      if (nx < -LIGHT_PAD || nx >= CHUNK.SIZE + LIGHT_PAD ||
          nz < -LIGHT_PAD || nz >= CHUNK.SIZE + LIGHT_PAD ||
          ny < 0 || ny >= CHUNK.HEIGHT) continue;
      const j = lightIndex(nx, ny, nz);
      if (_lightBuf[j] >= lvl - 1) continue;
      if (Blocks.isOpaque(gb(nx, ny, nz))) continue;   // un mur arrête la lumière
      _lightBuf[j] = lvl - 1;
      _lightQueue[tail++] = j;
    }
  }
  return _lightBuf;
}

const LIGHT_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.key = cx + "," + cz;
    // Deux octets par bloc : au-delà de 256 identifiants, la palette de
    // matériaux et leurs variantes de forme ne tiennent plus sur un seul.
    // Coût : 32 Ko par chunk, soit environ 1,6 Mo pour la zone chargée.
    this.blocks = new Uint16Array(CHUNK.SIZE * CHUNK.SIZE * CHUNK.HEIGHT);
    this.meshes = [];
    this.built = false;
    this.lights = [];      // sources lumineuses, en coordonnées locales
  }

  // Recense les blocs émissifs du chunk. Tenu à jour plutôt que recalculé :
  // parcourir 16 384 blocs à chaque maillage pour trouver deux torches serait
  // du gaspillage.
  scanLights() {
    this.lights.length = 0;
    for (let y = 0; y < CHUNK.HEIGHT; y++)
      for (let z = 0; z < CHUNK.SIZE; z++)
        for (let x = 0; x < CHUNK.SIZE; x++) {
          const lv = Blocks.lightOf(this.blocks[Chunk.index(x, y, z)]);
          if (lv) this.lights.push([x, y, z, lv]);
        }
  }

  static index(x, y, z) { return x + z * CHUNK.SIZE + y * CHUNK.SIZE * CHUNK.SIZE; }

  get(x, y, z) {
    if (y < 0 || y >= CHUNK.HEIGHT) return Blocks.B.AIR;
    return this.blocks[Chunk.index(x, y, z)];
  }
  set(x, y, z, id) { this.blocks[Chunk.index(x, y, z)] = id; }

  generate() {
    const ox = this.cx * CHUNK.SIZE, oz = this.cz * CHUNK.SIZE;
    for (let y = 0; y < CHUNK.HEIGHT; y++)
      for (let z = 0; z < CHUNK.SIZE; z++)
        for (let x = 0; x < CHUNK.SIZE; x++)
          this.blocks[Chunk.index(x, y, z)] = WorldGen.blockAt(ox + x, y, oz + z);

    const edits = Save.getEdits(this.key);
    if (edits) for (const [i, id] of Object.entries(edits)) this.blocks[+i] = id;
    this.scanLights();
  }

  dispose() {
    for (const m of this.meshes) {
      if (typeof Shadows !== "undefined") Shadows.removeMesh(m);
      m.dispose();
    }
    this.meshes.length = 0;
    this.built = false;
  }

  // Hauteur du plus haut bloc opaque de chaque colonne, bordures comprises.
  // Sert à assombrir ce qui est enfoui : une grotte devient sombre, une
  // falaise reste éclairée puisque la lumière arrive par la cellule d'air.
  _skyMap(gb) {
    const N = CHUNK.SIZE + 2;
    const top = new Int16Array(N * N).fill(-1);
    for (let z = -1; z <= CHUNK.SIZE; z++) {
      for (let x = -1; x <= CHUNK.SIZE; x++) {
        let t = -1;
        for (let y = CHUNK.HEIGHT - 1; y >= 0; y--) {
          if (Blocks.isOpaque(gb(x, y, z))) { t = y; break; }
        }
        top[(z + 1) * N + (x + 1)] = t;
      }
    }
    return top;
  }

  buildMesh(scene, world, mats) {
    this.dispose();
    const { B, FACES, isOpaque, uvRect, shapeOf, isFullCube } = Blocks;
    const ox = this.cx * CHUNK.SIZE, oz = this.cz * CHUNK.SIZE;
    const N = CHUNK.SIZE + 2;

    const gb = (x, y, z) => {
      if (x >= 0 && x < CHUNK.SIZE && z >= 0 && z < CHUNK.SIZE)
        return this.get(x, y, z);
      return world.getBlock(ox + x, y, oz + z);
    };

    // Sources du chunk et de ceux qui l'entourent : une torche voisine
    // éclaire par-dessus la frontière.
    const sources = [];
    for (const l of this.lights) sources.push(l);
    const span = Math.ceil(LIGHT_PAD / CHUNK.SIZE);
    for (let dz = -span; dz <= span; dz++)
      for (let dx = -span; dx <= span; dx++) {
        if (!dx && !dz) continue;
        const nc = world.chunks.get(world.key(this.cx + dx, this.cz + dz));
        if (!nc) continue;
        for (const l of nc.lights)
          sources.push([l[0] + dx * CHUNK.SIZE, l[1], l[2] + dz * CHUNK.SIZE, l[3]]);
      }
    const lightBuf = sources.length ? computeLight(sources, gb) : null;
    const torchAt = (x, y, z) => {
      if (!lightBuf) return 0;
      if (x < -LIGHT_PAD || x >= CHUNK.SIZE + LIGHT_PAD ||
          z < -LIGHT_PAD || z >= CHUNK.SIZE + LIGHT_PAD ||
          y < 0 || y >= CHUNK.HEIGHT) return 0;
      return lightBuf[lightIndex(x, y, z)] / LIGHT_MAX;
    };

    const top = this._skyMap(gb);
    const skyAt = (x, y, z) => {
      if (x < -1 || x > CHUNK.SIZE || z < -1 || z > CHUNK.SIZE) return 1;
      const depth = top[(z + 1) * N + (x + 1)] - y;
      if (depth <= 0) return 1;
      return SKY_FLOOR + (1 - SKY_FLOOR) * Math.exp(-depth / 4.5);
    };

    const buf = () => ({ pos: [], idx: [], uv: [], nrm: [], col: [] });
    const solid = buf(), water = buf(), glass = buf();
    const ao = (s1, s2, c) => (s1 && s2) ? 0 : 3 - (s1 + s2 + c);

    for (let y = 0; y < CHUNK.HEIGHT; y++) {
      for (let z = 0; z < CHUNK.SIZE; z++) {
        for (let x = 0; x < CHUNK.SIZE; x++) {
          const id = this.blocks[Chunk.index(x, y, z)];
          if (id === B.AIR) continue;

          const target = id === B.WATER ? water
                       : Blocks.isGlassy(id) ? glass : solid;
          const tiles = FACES[id];
          if (!tiles) continue;
          const boxes = shapeOf(id);
          const plain = isFullCube(id);

          for (const box of boxes) {
            for (const d of DIRS) {
              const N_AX = d.axis;                       // axe de la normale
              const face = d.n[N_AX] > 0 ? box[N_AX + 3] : box[N_AX];
              // La face touche-t-elle le bord du cube ? Seule une face au bord
              // peut être masquée par le voisin, ou éclairée par lui.
              const atEdge = d.n[N_AX] > 0 ? face >= 1 : face <= 0;

              const nx = x + d.n[0], ny = y + d.n[1], nz = z + d.n[2];
              const nb = atEdge ? gb(nx, ny, nz) : B.AIR;

              if (atEdge) {
                if (id === B.WATER) { if (nb !== B.AIR) continue; }
                else if (Blocks.isGlassy(id)) {
                  if (isOpaque(nb) || (Blocks.isGlassy(nb) && nb === id)) continue;
                }
                else if (isOpaque(nb)) continue;
              } else if (!plain && boxes.length > 1) {
                // Face intérieure entre deux boîtes du même bloc : inutile de
                // la dessiner si une autre boîte l'occulte entièrement.
                if (coveredBy(boxes, box, d, face)) continue;
              }

              // --- Lumière : occlusion des coins + enfouissement
              const lum = Math.max(
                atEdge ? skyAt(nx, ny, nz) : skyAt(x, y, z),
                atEdge ? torchAt(nx, ny, nz) : torchAt(x, y, z));
              const light = new Array(4);
              for (let k = 0; k < 4; k++) {
                if (!atEdge) { light[k] = AO_LEVELS[3] * lum; continue; }
                const i = k === 1 || k === 2 ? 1 : -1;
                const j = k >= 2 ? 1 : -1;
                const o1 = isOpaque(gb(nx + d.u[0] * i, ny + d.u[1] * i, nz + d.u[2] * i)) ? 1 : 0;
                const o2 = isOpaque(gb(nx + d.v[0] * j, ny + d.v[1] * j, nz + d.v[2] * j)) ? 1 : 0;
                const oc = isOpaque(gb(nx + d.u[0] * i + d.v[0] * j,
                                       ny + d.u[1] * i + d.v[1] * j,
                                       nz + d.u[2] * i + d.v[2] * j)) ? 1 : 0;
                light[k] = AO_LEVELS[ao(o1, o2, oc)] * lum;
              }

              // --- Sommets : les 0/1 du cube deviennent les bornes de la boîte
              const U = d.uAxis, V = d.vAxis;
              const base = target.pos.length / 3;
              const r = uvRect(tiles[d.f]);
              const loc = [0, 0, 0];

              for (let k = 0; k < 4; k++) {
                const i = k === 1 || k === 2 ? 1 : 0;
                const j = k >= 2 ? 1 : 0;
                loc[N_AX] = face;
                const cu = d.o[U] + d.u[U] * i;          // 0 ou 1
                const cv = d.o[V] + d.v[V] * j;
                loc[U] = cu === 0 ? box[U] : box[U + 3];
                loc[V] = cv === 0 ? box[V] : box[V + 3];

                let py = y + loc[1];
                if (id === B.WATER && d.n[1] === 1) py = y + 0.88;

                target.pos.push(ox + x + loc[0], py, oz + z + loc[2]);
                target.nrm.push(d.n[0], d.n[1], d.n[2]);
                const L = light[k];
                target.col.push(L * d.t[0], L * d.t[1], L * d.t[2], 1);

                // Coordonnées de texture proportionnelles à la portion occupée
                const fu = d.u[U] > 0 ? loc[U] : 1 - loc[U];
                const fv = d.v[V] > 0 ? loc[V] : 1 - loc[V];
                target.uv.push(r.u0 + (r.u1 - r.u0) * fu,
                               r.v0 + (r.v1 - r.v0) * fv);
              }

              if (light[0] + light[2] > light[1] + light[3])
                target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
              else
                target.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            }
          }
        }
      }
    }

    const make = (name, b, mat, alphaIndex) => {
      if (b.idx.length === 0) return;
      const mesh = new BABYLON.Mesh(name, scene);
      const vd = new BABYLON.VertexData();
      vd.positions = b.pos; vd.indices = b.idx; vd.uvs = b.uv;
      vd.normals = b.nrm; vd.colors = b.col;
      vd.applyToMesh(mesh);
      mesh.material = mat;
      mesh.useVertexColors = true;
      mesh.isPickable = false;
      mesh.alphaIndex = alphaIndex;
      mesh.freezeWorldMatrix();
      mesh._chunkKey = this.key;
      if (typeof Shadows !== "undefined" && Shadows.isEnabled())
        mesh.receiveShadows = true;
      this.meshes.push(mesh);
    };

    make("c_" + this.key, solid, mats.solid, 0);
    make("g_" + this.key, glass, mats.glass, 1);
    make("w_" + this.key, water, mats.water, 2);
    this.built = true;
  }
}
