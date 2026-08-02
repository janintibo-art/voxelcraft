// Monde "infini" : les chunks sont chargés autour du joueur et déchargés au loin.
// La construction des maillages est étalée sur plusieurs frames (file d'attente)
// pour ne jamais bloquer le rendu.
class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();       // "cx,cz" -> Chunk
    this.buildQueue = [];          // chunks en attente de maillage
    this.RADIUS = 3;               // rayon de chargement (7x7 chunks)

    // Matériau des blocs (atlas) — backFaceCulling désactivé : robuste et
    // le coût est faible car les faces cachées ne sont même pas générées.
    this.solidMat = new BABYLON.StandardMaterial("solid", scene);
    this.solidMat.diffuseTexture = Blocks.createAtlasTexture(scene);
    this.solidMat.specularColor = new BABYLON.Color3(0, 0, 0);
    this.solidMat.backFaceCulling = false;
    this.solidMat.freeze();

    this.waterMat = new BABYLON.StandardMaterial("water", scene);
    this.waterMat.diffuseColor = new BABYLON.Color3(0.22, 0.42, 0.85);
    this.waterMat.alpha = 0.6;
    this.waterMat.specularColor = new BABYLON.Color3(0.3, 0.3, 0.3);
    this.waterMat.backFaceCulling = false;
    this.waterMat.freeze();
  }

  key(cx, cz) { return cx + "," + cz; }

  // Bloc en coordonnées MONDE. Si le chunk n'est pas chargé, on interroge
  // directement la génération (déterministe) + les éditions sauvegardées.
  getBlock(x, y, z) {
    if (y < 0) return Blocks.B.STONE;
    if (y >= CHUNK.HEIGHT) return Blocks.B.AIR;
    const cx = Math.floor(x / CHUNK.SIZE), cz = Math.floor(z / CHUNK.SIZE);
    const lx = x - cx * CHUNK.SIZE, lz = z - cz * CHUNK.SIZE;
    const chunk = this.chunks.get(this.key(cx, cz));
    if (chunk) return chunk.get(lx, y, lz);
    const edits = Save.getEdits(this.key(cx, cz));
    if (edits) {
      const e = edits[Chunk.index(lx, y, lz)];
      if (e !== undefined) return e;
    }
    return WorldGen.blockAt(x, y, z);
  }

  isSolidAt(x, y, z) { return Blocks.isSolid(this.getBlock(x, y, z)); }

  // Pose / casse un bloc, sauvegarde l'édition, reconstruit le(s) maillage(s).
  setBlock(x, y, z, id) {
    if (y < 0 || y >= CHUNK.HEIGHT) return;
    const cx = Math.floor(x / CHUNK.SIZE), cz = Math.floor(z / CHUNK.SIZE);
    const lx = x - cx * CHUNK.SIZE, lz = z - cz * CHUNK.SIZE;
    const chunk = this.chunks.get(this.key(cx, cz));
    if (!chunk) return;
    chunk.set(lx, y, lz, id);
    Save.setEdit(chunk.key, Chunk.index(lx, y, lz), id);
    chunk.buildMesh(this.scene, this, this.solidMat, this.waterMat);
    // Bloc en bordure -> reconstruire aussi le chunk voisin concerné
    const neighbors = [];
    if (lx === 0) neighbors.push([cx - 1, cz]);
    if (lx === CHUNK.SIZE - 1) neighbors.push([cx + 1, cz]);
    if (lz === 0) neighbors.push([cx, cz - 1]);
    if (lz === CHUNK.SIZE - 1) neighbors.push([cx, cz + 1]);
    for (const [nx, nz] of neighbors) {
      const nc = this.chunks.get(this.key(nx, nz));
      if (nc && nc.built) nc.buildMesh(this.scene, this, this.solidMat, this.waterMat);
    }
  }

  // Appelé chaque frame : charge autour du joueur, décharge au loin,
  // et construit AU PLUS un maillage par frame (fluidité).
  update(playerPos) {
    const pcx = Math.floor(playerPos.x / CHUNK.SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK.SIZE);

    // Chargement (en spirale de distance croissante)
    for (let r = 0; r <= this.RADIUS; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const cx = pcx + dx, cz = pcz + dz, k = this.key(cx, cz);
          if (!this.chunks.has(k)) {
            const c = new Chunk(cx, cz);
            c.generate();
            this.chunks.set(k, c);
            this.buildQueue.push(c);
          }
        }
      }
    }

    // Déchargement
    for (const [k, c] of this.chunks) {
      if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > this.RADIUS + 2) {
        c.dispose();
        this.chunks.delete(k);
        const qi = this.buildQueue.indexOf(c);
        if (qi >= 0) this.buildQueue.splice(qi, 1);
      }
    }

    // Maillage : 1 chunk max par frame, le plus proche d'abord
    if (this.buildQueue.length > 0) {
      this.buildQueue.sort((a, b) =>
        (Math.abs(a.cx - pcx) + Math.abs(a.cz - pcz)) -
        (Math.abs(b.cx - pcx) + Math.abs(b.cz - pcz)));
      const c = this.buildQueue.shift();
      c.buildMesh(this.scene, this, this.solidMat, this.waterMat);
    }
  }

  get pendingBuilds() { return this.buildQueue.length; }
}
