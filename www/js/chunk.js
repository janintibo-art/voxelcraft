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

// Chaque direction : normale n, tangentes u/v, coin d'origine o, index de tuile
const DIRS = [
  { n: [0, 1, 0],  o: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], f: 0 },
  { n: [0, -1, 0], o: [0, 0, 0], u: [0, 0, 1], v: [1, 0, 0], f: 2 },
  { n: [1, 0, 0],  o: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], f: 1 },
  { n: [-1, 0, 0], o: [0, 0, 1], u: [0, 0, -1], v: [0, 1, 0], f: 1 },
  { n: [0, 0, 1],  o: [1, 0, 1], u: [-1, 0, 0], v: [0, 1, 0], f: 1 },
  { n: [0, 0, -1], o: [0, 0, 0], u: [1, 0, 0],  v: [0, 1, 0], f: 1 }
];

// Teintes normalisées : la face la plus exposée atteint exactement 1
(() => {
  const tints = DIRS.map(d => faceTint(d.n));
  const peak = Math.max(...tints.map(t => Math.max(...t)));
  DIRS.forEach((d, i) => { d.t = tints[i].map(v => v / peak); });
})();

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.key = cx + "," + cz;
    this.blocks = new Uint8Array(CHUNK.SIZE * CHUNK.SIZE * CHUNK.HEIGHT);
    this.meshes = [];
    this.built = false;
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
  }

  dispose() {
    for (const m of this.meshes) m.dispose();
    this.meshes.length = 0;
    this.built = false;
  }

  buildMesh(scene, world, mats) {
    this.dispose();
    const { B, FACES, isOpaque, uvRect } = Blocks;
    const ox = this.cx * CHUNK.SIZE, oz = this.cz * CHUNK.SIZE;

    // Lecture d'un bloc en coordonnées locales, avec repli sur le monde
    const gb = (x, y, z) => {
      if (x >= 0 && x < CHUNK.SIZE && z >= 0 && z < CHUNK.SIZE)
        return this.get(x, y, z);
      return world.getBlock(ox + x, y, oz + z);
    };

    const buf = () => ({ pos: [], idx: [], uv: [], nrm: [], col: [] });
    const solid = buf(), water = buf(), glass = buf();

    const ao = (s1, s2, c) => (s1 && s2) ? 0 : 3 - (s1 + s2 + c);

    for (let y = 0; y < CHUNK.HEIGHT; y++) {
      for (let z = 0; z < CHUNK.SIZE; z++) {
        for (let x = 0; x < CHUNK.SIZE; x++) {
          const id = this.blocks[Chunk.index(x, y, z)];
          if (id === B.AIR) continue;

          const target = id === B.WATER ? water : id === B.GLASS ? glass : solid;
          const tiles = FACES[id];

          for (const d of DIRS) {
            const nx = x + d.n[0], ny = y + d.n[1], nz = z + d.n[2];
            const nb = gb(nx, ny, nz);

            // Face visible ?
            if (id === B.WATER) { if (nb !== B.AIR) continue; }
            else if (id === B.GLASS) { if (isOpaque(nb) || nb === B.GLASS) continue; }
            else if (isOpaque(nb)) continue;

            // --- Occlusion ambiante : 4 sommets, 3 voisins chacun
            const light = new Array(4);
            for (let k = 0; k < 4; k++) {
              const i = k === 1 || k === 2 ? 1 : -1;   // signe le long de u
              const j = k >= 2 ? 1 : -1;               // signe le long de v
              const su = [nx + d.u[0] * i, ny + d.u[1] * i, nz + d.u[2] * i];
              const sv = [nx + d.v[0] * j, ny + d.v[1] * j, nz + d.v[2] * j];
              const sc = [nx + d.u[0] * i + d.v[0] * j,
                          ny + d.u[1] * i + d.v[1] * j,
                          nz + d.u[2] * i + d.v[2] * j];
              const o1 = isOpaque(gb(su[0], su[1], su[2])) ? 1 : 0;
              const o2 = isOpaque(gb(sv[0], sv[1], sv[2])) ? 1 : 0;
              const oc = isOpaque(gb(sc[0], sc[1], sc[2])) ? 1 : 0;
              light[k] = AO_LEVELS[ao(o1, o2, oc)];
            }

            // Sommets du quad : (0,0) (1,0) (1,1) (0,1) dans le repère (u,v)
            const base = target.pos.length / 3;
            const top = (id === B.WATER && d.n[1] === 1) ? 0.88 : 1; // surface d'eau abaissée
            for (let k = 0; k < 4; k++) {
              const i = k === 1 || k === 2 ? 1 : 0;
              const j = k >= 2 ? 1 : 0;
              const px = x + d.o[0] + d.u[0] * i + d.v[0] * j;
              let   py = y + d.o[1] + d.u[1] * i + d.v[1] * j;
              const pz = z + d.o[2] + d.u[2] * i + d.v[2] * j;
              if (id === B.WATER && py === y + 1) py = y + top;
              target.pos.push(ox + px, py, oz + pz);
              target.nrm.push(d.n[0], d.n[1], d.n[2]);
              const L = light[k];
              target.col.push(L * d.t[0], L * d.t[1], L * d.t[2], 1);
            }

            const r = uvRect(tiles[d.f]);
            target.uv.push(r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v1);

            // Découpe du quad selon la diagonale la moins contrastée (anti-artefact AO)
            if (light[0] + light[2] > light[1] + light[3])
              target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
            else
              target.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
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
      this.meshes.push(mesh);
    };

    make("c_" + this.key, solid, mats.solid, 0);
    make("g_" + this.key, glass, mats.glass, 1);
    make("w_" + this.key, water, mats.water, 2);
    this.built = true;
  }
}
