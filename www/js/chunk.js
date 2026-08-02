// Un chunk = colonne de 16 x 64 x 16 blocs.
// OPTIMISATION CLÉ : on ne génère que les faces en contact avec de l'air/eau.
// Un chunk plein de pierre = 0 triangle. Résultat : ~95 % de faces en moins.
const CHUNK = { SIZE: 16, HEIGHT: 64 };

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.key = cx + "," + cz;
    this.blocks = new Uint8Array(CHUNK.SIZE * CHUNK.SIZE * CHUNK.HEIGHT);
    this.solidMesh = null;
    this.waterMesh = null;
    this.built = false;
  }

  static index(x, y, z) { return x + z * CHUNK.SIZE + y * CHUNK.SIZE * CHUNK.SIZE; }

  get(x, y, z) {
    if (y < 0 || y >= CHUNK.HEIGHT) return Blocks.B.AIR;
    return this.blocks[Chunk.index(x, y, z)];
  }

  set(x, y, z, id) { this.blocks[Chunk.index(x, y, z)] = id; }

  // Remplit le chunk depuis la génération procédurale, puis applique
  // les blocs modifiés par le joueur (sauvegarde).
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
    if (this.solidMesh) { this.solidMesh.dispose(); this.solidMesh = null; }
    if (this.waterMesh) { this.waterMesh.dispose(); this.waterMesh = null; }
    this.built = false;
  }

  // (Re)construit les maillages. `world.getBlock` permet de tester les blocs
  // des chunks voisins pour les faces en bordure.
  buildMesh(scene, world, solidMat, waterMat) {
    this.dispose();
    const { B, FACES, isOpaque, uvRect } = Blocks;
    const ox = this.cx * CHUNK.SIZE, oz = this.cz * CHUNK.SIZE;

    // 6 directions : [dx,dy,dz, 4 coins du quad, indice de face (0=dessus,1=côté,2=dessous)]
    const DIRS = [
      { d: [0, 1, 0],  f: 0, c: [[0,1,0],[0,1,1],[1,1,1],[1,1,0]] },  // +Y
      { d: [0, -1, 0], f: 2, c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },  // -Y
      { d: [1, 0, 0],  f: 1, c: [[1,0,0],[1,1,0],[1,1,1],[1,0,1]] },  // +X
      { d: [-1, 0, 0], f: 1, c: [[0,0,1],[0,1,1],[0,1,0],[0,0,0]] },  // -X
      { d: [0, 0, 1],  f: 1, c: [[1,0,1],[1,1,1],[0,1,1],[0,0,1]] },  // +Z
      { d: [0, 0, -1], f: 1, c: [[0,0,0],[0,1,0],[1,1,0],[1,0,0]] }   // -Z
    ];

    const sPos = [], sIdx = [], sUV = [], sNrm = [];
    const wPos = [], wIdx = [], wUV = [], wNrm = [];

    const pushFace = (pos, idx, uv, nrm, x, y, z, dir, tile) => {
      const base = pos.length / 3;
      for (const c of dir.c) pos.push(ox + x + c[0], y + c[1], oz + z + c[2]);
      const n = dir.d;
      for (let i = 0; i < 4; i++) nrm.push(n[0], n[1], n[2]);
      const r = uvRect(tile);
      uv.push(r.u0, r.v0, r.u0, r.v1, r.u1, r.v1, r.u1, r.v0);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    for (let y = 0; y < CHUNK.HEIGHT; y++) {
      for (let z = 0; z < CHUNK.SIZE; z++) {
        for (let x = 0; x < CHUNK.SIZE; x++) {
          const id = this.blocks[Chunk.index(x, y, z)];
          if (id === B.AIR) continue;

          for (const dir of DIRS) {
            const nx = x + dir.d[0], ny = y + dir.d[1], nz = z + dir.d[2];
            let n;
            if (nx < 0 || nx >= CHUNK.SIZE || nz < 0 || nz >= CHUNK.SIZE)
              n = world.getBlock(ox + nx, ny, oz + nz);   // chunk voisin
            else
              n = this.get(nx, ny, nz);

            if (id === B.WATER) {
              if (n !== B.AIR) continue;                   // eau : face seulement contre l'air
              pushFace(wPos, wIdx, wUV, wNrm, x, y, z, dir, FACES[id][dir.f]);
            } else {
              if (isOpaque(n)) continue;                   // face cachée -> pas dessinée
              pushFace(sPos, sIdx, sUV, sNrm, x, y, z, dir, FACES[id][dir.f]);
            }
          }
        }
      }
    }

    const makeMesh = (name, pos, idx, uv, nrm, mat) => {
      if (idx.length === 0) return null;
      const mesh = new BABYLON.Mesh(name, scene);
      const vd = new BABYLON.VertexData();
      vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.normals = nrm;
      vd.applyToMesh(mesh);
      mesh.material = mat;
      mesh.freezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = false;
      mesh.isPickable = false;
      return mesh;
    };

    this.solidMesh = makeMesh("chunk_" + this.key, sPos, sIdx, sUV, sNrm, solidMat);
    this.waterMesh = makeMesh("water_" + this.key, wPos, wIdx, wUV, wNrm, waterMat);
    this.built = true;
  }
}
