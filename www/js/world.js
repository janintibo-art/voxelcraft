// Monde infini : chunks chargés autour du joueur, déchargés au loin,
// maillage étalé sur plusieurs frames.
class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.buildQueue = [];
    this.RADIUS = 3;

    const atlas = Blocks.createAtlasTexture(scene);
    this.atlas = atlas;

    // L'éclairage réel est dans les couleurs de sommets (AO + orientation),
    // donc les matériaux restent neutres : pas de spéculaire, pas de reflet parasite.
    const base = name => {
      const m = new BABYLON.StandardMaterial(name, scene);
      m.diffuseTexture = atlas;
      m.specularColor = new BABYLON.Color3(0, 0, 0);
      m.ambientColor = new BABYLON.Color3(0, 0, 0);
      m.backFaceCulling = true;
      return m;
    };

    this.mats = {
      solid: base("solid"),
      glass: base("glass"),
      water: base("water")
    };
    this.mats.glass.alpha = 0.55;
    this.mats.glass.backFaceCulling = false;
    this.mats.glass.separateCullingPass = true;
    this.mats.water.alpha = 0.72;
    this.mats.water.backFaceCulling = false;
  }

  key(cx, cz) { return cx + "," + cz; }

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

  // Applique un lot de modifications d'un seul tenant.
  //
  // Passer par setBlock pour chaque case reconstruirait le maillage du chunk
  // à chaque bloc : remplir une zone de mille cases coûterait mille maillages.
  // Ici on écrit d'abord tout, puis on remaille chaque chunk touché une fois.
  // Renvoie l'état antérieur, de quoi annuler l'opération.
  setBlocks(changes) {
    const dirty = new Set();
    const before = [];
    let lightChanged = false;

    for (const [x, y, z, id] of changes) {
      if (y < 0 || y >= CHUNK.HEIGHT) continue;
      const cx = Math.floor(x / CHUNK.SIZE), cz = Math.floor(z / CHUNK.SIZE);
      const chunk = this.chunks.get(this.key(cx, cz));
      if (!chunk) continue;
      const lx = x - cx * CHUNK.SIZE, lz = z - cz * CHUNK.SIZE;
      const old = chunk.get(lx, y, lz);
      if (old === id) continue;

      before.push([x, y, z, old]);
      chunk.set(lx, y, lz, id);
      Save.setEdit(chunk.key, Chunk.index(lx, y, lz), id);
      if (Blocks.lightOf(old) !== Blocks.lightOf(id)) lightChanged = true;

      dirty.add(chunk);
      if (lx === 0) this._addChunk(dirty, cx - 1, cz);
      if (lx === CHUNK.SIZE - 1) this._addChunk(dirty, cx + 1, cz);
      if (lz === 0) this._addChunk(dirty, cx, cz - 1);
      if (lz === CHUNK.SIZE - 1) this._addChunk(dirty, cx, cz + 1);
    }

    for (const c of dirty) c.scanLights();

    if (lightChanged) {
      // La lumière déborde des frontières : on élargit aux chunks à portée
      const span = Math.ceil(LIGHT_PAD / CHUNK.SIZE);
      for (const c of [...dirty])
        for (let dz = -span; dz <= span; dz++)
          for (let dx = -span; dx <= span; dx++)
            this._addChunk(dirty, c.cx + dx, c.cz + dz);
    }

    for (const c of dirty) c.buildMesh(this.scene, this, this.mats);
    // Un bloc retiré peut priver de support ce qui reposait dessus
    if (typeof Falling !== "undefined") Falling.notifyAll(before);
    return before;
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= CHUNK.HEIGHT) return false;
    const cx = Math.floor(x / CHUNK.SIZE), cz = Math.floor(z / CHUNK.SIZE);
    const lx = x - cx * CHUNK.SIZE, lz = z - cz * CHUNK.SIZE;
    const chunk = this.chunks.get(this.key(cx, cz));
    if (!chunk) return false;
    const before = chunk.get(lx, y, lz);
    chunk.set(lx, y, lz, id);
    Save.setEdit(chunk.key, Chunk.index(lx, y, lz), id);

    // Poser ou retirer une source lumineuse change l'éclairage alentour :
    // il faut alors reconstruire aussi les chunks voisins, pas seulement
    // celui qui borde le bloc modifié.
    const lightChanged = Blocks.lightOf(before) !== Blocks.lightOf(id);
    if (lightChanged) chunk.scanLights();

    const dirty = new Set([chunk]);
    if (lightChanged) {
      const span = Math.ceil(LIGHT_PAD / CHUNK.SIZE);
      for (let dz = -span; dz <= span; dz++)
        for (let dx = -span; dx <= span; dx++) {
          const c = this.chunks.get(this.key(cx + dx, cz + dz));
          if (c && c.built) dirty.add(c);
        }
    } else {
      if (lx === 0) this._addChunk(dirty, cx - 1, cz);
      if (lx === CHUNK.SIZE - 1) this._addChunk(dirty, cx + 1, cz);
      if (lz === 0) this._addChunk(dirty, cx, cz - 1);
      if (lz === CHUNK.SIZE - 1) this._addChunk(dirty, cx, cz + 1);
    }
    for (const c of dirty) c.buildMesh(this.scene, this, this.mats);
    if (typeof Falling !== "undefined") Falling.notify(x, y, z);
    return true;
  }

  _addChunk(set, cx, cz) {
    const c = this.chunks.get(this.key(cx, cz));
    if (c && c.built) set.add(c);
  }

  update(playerPos, budget = 1) {
    const pcx = Math.floor(playerPos.x / CHUNK.SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK.SIZE);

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

    for (const [k, c] of this.chunks) {
      if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > this.RADIUS + 1) {
        c.dispose();
        this.chunks.delete(k);
        const qi = this.buildQueue.indexOf(c);
        if (qi >= 0) this.buildQueue.splice(qi, 1);
      }
    }

    if (this.buildQueue.length > 0) {
      this.buildQueue.sort((a, b) =>
        (Math.abs(a.cx - pcx) + Math.abs(a.cz - pcz)) -
        (Math.abs(b.cx - pcx) + Math.abs(b.cz - pcz)));
      for (let i = 0; i < budget && this.buildQueue.length; i++)
        this.buildQueue.shift().buildMesh(this.scene, this, this.mats);
    }
  }

  get pendingBuilds() { return this.buildQueue.length; }
}
