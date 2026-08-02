// Types de blocs + atlas de textures généré par code (aucun asset externe)
const Blocks = (() => {
  const B = {
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4,
    WOOD: 5, LEAVES: 6, WATER: 7, PLANK: 8
  };

  // Tuiles de l'atlas 4x4 (index 0..15)
  const T = {
    GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3,
    SAND: 4, WOOD_SIDE: 5, WOOD_TOP: 6, LEAVES: 7,
    WATER: 8, PLANK: 9
  };

  // Pour chaque bloc : tuile [dessus, côté, dessous]
  const FACES = {
    [B.GRASS]:  [T.GRASS_TOP, T.GRASS_SIDE, T.DIRT],
    [B.DIRT]:   [T.DIRT, T.DIRT, T.DIRT],
    [B.STONE]:  [T.STONE, T.STONE, T.STONE],
    [B.SAND]:   [T.SAND, T.SAND, T.SAND],
    [B.WOOD]:   [T.WOOD_TOP, T.WOOD_SIDE, T.WOOD_TOP],
    [B.LEAVES]: [T.LEAVES, T.LEAVES, T.LEAVES],
    [B.WATER]:  [T.WATER, T.WATER, T.WATER],
    [B.PLANK]:  [T.PLANK, T.PLANK, T.PLANK]
  };

  const isSolid = id => id !== B.AIR && id !== B.WATER;
  const isOpaque = id => id !== B.AIR && id !== B.WATER; // feuilles = cubes pleins

  const ATLAS = 4;          // 4x4 tuiles
  const TILE = 16;          // 16 px par tuile

  // UV d'une tuile (avec léger retrait anti-saignement)
  function uvRect(tile) {
    const col = tile % ATLAS, row = Math.floor(tile / ATLAS);
    const s = 1 / ATLAS, e = 0.004;
    return {
      u0: col * s + e, v0: 1 - (row + 1) * s + e,
      u1: (col + 1) * s - e, v1: 1 - row * s - e
    };
  }

  // Dessine l'atlas dans un canvas (couleur de base + grain aléatoire seedé)
  function drawAtlas(ctx) {
    const rnd = (() => { let s = 1337; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const tiles = {
      [T.GRASS_TOP]:  ["#4caf3e", "#3f9433", "#5cc44b"],
      [T.GRASS_SIDE]: ["#7a5230", "#4caf3e", "#6b4628"],
      [T.DIRT]:       ["#7a5230", "#6b4628", "#8a5f3a"],
      [T.STONE]:      ["#8d8d8d", "#7c7c7c", "#9c9c9c"],
      [T.SAND]:       ["#e0d29a", "#d4c488", "#eadfad"],
      [T.WOOD_SIDE]:  ["#6e5230", "#5c4426", "#7d5f39"],
      [T.WOOD_TOP]:   ["#a8895c", "#96784e", "#b7986a"],
      [T.LEAVES]:     ["#2f7a26", "#28691f", "#398f2e"],
      [T.WATER]:      ["#3d6ed9", "#3564c9", "#4a7ce6"],
      [T.PLANK]:      ["#b08b52", "#9e7a44", "#c09a60"]
    };
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(0, 0, ATLAS * TILE, ATLAS * TILE);
    for (const [tile, cols] of Object.entries(tiles)) {
      const t = +tile, ox = (t % ATLAS) * TILE, oy = Math.floor(t / ATLAS) * TILE;
      ctx.fillStyle = cols[0];
      ctx.fillRect(ox, oy, TILE, TILE);
      // grain
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = rnd() < 0.5 ? cols[1] : cols[2];
        ctx.fillRect(ox + (rnd() * TILE) | 0, oy + (rnd() * TILE) | 0, 1, 1);
      }
      // cas particulier : côté herbe = terre + bande verte en haut
      if (t === T.GRASS_SIDE) {
        ctx.fillStyle = cols[1];
        ctx.fillRect(ox, oy, TILE, 4);
        for (let i = 0; i < 10; i++) {
          ctx.fillRect(ox + (rnd() * TILE) | 0, oy + 4 + (rnd() * 2) | 0, 1, 1);
        }
      }
      // anneaux du tronc
      if (t === T.WOOD_TOP) {
        ctx.strokeStyle = cols[1];
        ctx.strokeRect(ox + 3.5, oy + 3.5, 9, 9);
      }
    }
  }

  // Crée la texture atlas Babylon (DynamicTexture, filtrage NEAREST = look pixel)
  function createAtlasTexture(scene) {
    const size = ATLAS * TILE;
    const tex = new BABYLON.DynamicTexture("atlas", size, scene, false,
      BABYLON.Texture.NEAREST_SAMPLINGMODE);
    drawAtlas(tex.getContext());
    tex.update(false);
    tex.hasAlpha = false;
    return tex;
  }

  // Icône de bloc pour la hotbar (data URL)
  function tileDataURL(tile) {
    const c = document.createElement("canvas");
    c.width = TILE; c.height = TILE;
    const ctx = c.getContext("2d");
    const full = document.createElement("canvas");
    full.width = ATLAS * TILE; full.height = ATLAS * TILE;
    drawAtlas(full.getContext("2d"));
    const col = tile % ATLAS, row = Math.floor(tile / ATLAS);
    ctx.drawImage(full, col * TILE, row * TILE, TILE, TILE, 0, 0, TILE, TILE);
    return c.toDataURL();
  }

  return { B, T, FACES, isSolid, isOpaque, uvRect, createAtlasTexture, tileDataURL };
})();
