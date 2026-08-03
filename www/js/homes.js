// Habitants.
//
// Un personnage peut s'installer dans une construction fermée. Reconnaître une
// « maison » se fait par remplissage de proche en proche depuis les pieds du
// joueur : si le volume d'air reste borné et n'atteint jamais le ciel, c'est un
// intérieur. Un abri percé ou un simple creux à ciel ouvert est refusé.
const Homes = (() => {
  const MAX_ROOM = 4000;      // au-delà, ce n'est plus une pièce
  const MIN_ROOM = 8;         // en deçà, c'est un placard
  const MAX_NPC = 4;          // limite d'affichage simultané

  let world = null;
  const npcs = [];            // { id, model, home, pos, target, wait, node }

  function init(w) { world = w; }

  const free = (x, y, z) => !Blocks.isSolid(world.getBlock(x, y, z));

  // Explore l'air accessible depuis un point. Renvoie la liste des cases si
  // l'espace forme bien un intérieur, ou null sinon.
  //
  // La propagation s'arrête aux cases exposées au ciel : elles sont comptées
  // comme ouvertures mais non franchies. Sans cela, une simple porte ferait
  // fuir l'exploration vers l'extérieur et aucune maison praticable ne serait
  // jamais reconnue.
  const MAX_OPENINGS = 10;

  function findRoom(x0, y0, z0) {
    if (!free(x0, y0, z0)) return null;
    if (openToSky(x0, y0, z0)) return null;             // on est dehors
    const seen = new Set();
    const cells = [];
    const queue = [[x0, y0, z0]];
    let openings = 0;
    seen.add(x0 + "," + y0 + "," + z0);
    const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

    while (queue.length) {
      const [x, y, z] = queue.pop();
      cells.push([x, y, z]);
      if (cells.length > MAX_ROOM) return null;         // trop vaste pour une pièce

      for (const d of DIRS) {
        const nx = x + d[0], ny = y + d[1], nz = z + d[2];
        if (ny < 0 || ny >= CHUNK.HEIGHT) return null;
        const k = nx + "," + ny + "," + nz;
        if (seen.has(k)) continue;
        if (!free(nx, ny, nz)) continue;
        seen.add(k);
        if (openToSky(nx, ny, nz)) {                    // porte ou fenêtre
          if (++openings > MAX_OPENINGS) return null;   // trop ouvert : pas un abri
          continue;                                     // on ne sort pas par là
        }
        queue.push([nx, ny, nz]);
      }
    }
    return cells.length >= MIN_ROOM ? cells : null;
  }

  // Y a-t-il un toit au-dessus de cette case ? Une dalle ou une marche abrite
  // aussi bien qu'un bloc plein : n'accepter que les cubes pleins reviendrait
  // à refuser toute maison au toit en pente.
  function openToSky(x, y, z) {
    for (let k = y + 1; k < CHUNK.HEIGHT; k++)
      if (Blocks.isSolid(world.getBlock(x, k, z))) return false;
    return true;
  }

  // Cases où un habitant tient debout : deux cases d'air sur un sol solide
  function standable(cells) {
    const set = new Set(cells.map(c => c.join(",")));
    return cells.filter(([x, y, z]) =>
      set.has(x + "," + (y + 1) + "," + z) &&
      Blocks.isSolid(world.getBlock(x, y - 1, z)));
  }

  // --- Habitants -----------------------------------------------------------
  function add(modelId, cells) {
    if (npcs.length >= MAX_NPC) return { ok: false, reason: "Quatre habitants au plus" };
    const spots = standable(cells);
    if (!spots.length) return { ok: false, reason: "Pas de place où se tenir" };
    const s = spots[Math.floor(Math.random() * spots.length)];
    const npc = {
      key: "npc" + Date.now() + Math.floor(Math.random() * 1000),
      walkSet: new Set(spots.map(c => c.join(","))),
      model: modelId,
      home: spots.map(c => c.slice()),
      pos: new BABYLON.Vector3(s[0] + 0.5, s[1], s[2] + 0.5),
      yaw: Math.random() * Math.PI * 2,
      path: null,
      wait: 1 + Math.random() * 3,
      node: null, anims: null
    };
    npcs.push(npc);
    save();
    return { ok: true, npc };
  }

  function removeAll() {
    for (const n of npcs) if (n.dispose) n.dispose();
    npcs.length = 0;
    save();
  }

  // Recherche de chemin A* sur les cases praticables du logis.
  // Marcher droit vers le but suffisait dans une pièce vide, mais le moindre
  // meuble bloquait l'habitant : il choisissait une autre destination et
  // restait planté devant l'obstacle.
  function pathFind(npc, from, to) {
    const okSet = npc.walkSet;
    if (!okSet) return null;
    const k = (x, y, z) => x + "," + y + "," + z;
    const start = k(from[0], from[1], from[2]);
    const goal = k(to[0], to[1], to[2]);
    if (start === goal) return [];
    if (!okSet.has(goal)) return null;

    const h = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const open = [[h(from, to), 0, from, null]];
    const came = new Map([[start, null]]);
    const cost = new Map([[start, 0]]);
    const STEPS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    let tours = 0;

    while (open.length && tours++ < 2000) {
      // Extraire le meilleur candidat par simple balayage : retrier la liste
      // entière à chaque étape coûte bien plus cher.
      let best = 0;
      for (let i = 1; i < open.length; i++)
        if (open[i][0] < open[best][0]) best = i;
      const [, g, cur] = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      const ck = k(cur[0], cur[1], cur[2]);
      if (ck === goal) break;

      for (const s of STEPS)
        for (const dy of [0, 1, -1]) {          // même niveau, une marche, une descente
          const n = [cur[0] + s[0], cur[1] + dy, cur[2] + s[2]];
          const nk = k(n[0], n[1], n[2]);
          if (!okSet.has(nk)) continue;
          const ng = g + 1 + (dy ? 0.4 : 0);     // les dénivelés coûtent un peu plus
          if (cost.has(nk) && cost.get(nk) <= ng) continue;
          cost.set(nk, ng);
          came.set(nk, ck);
          open.push([ng + h(n, to), ng, n, ck]);
        }
    }

    if (!came.has(goal)) return null;
    const path = [];
    let node = goal;
    while (node && node !== start) {
      const [x, y, z] = node.split(",").map(Number);
      path.unshift([x, y, z]);
      node = came.get(node);
    }
    return path;
  }

  // Déplacement : l'habitant suit le chemin calculé, case par case.
  function update(dt) {
    for (const n of npcs) {
      if (!n.walkSet) n.walkSet = new Set(n.home.map(c => c.join(",")));

      if (!n.path || !n.path.length) {
        n.wait -= dt;
        n.moving = false;
        if (n.wait > 0) continue;
        const spot = n.home[Math.floor(Math.random() * n.home.length)];
        const from = [Math.floor(n.pos.x), Math.round(n.pos.y), Math.floor(n.pos.z)];
        n.path = pathFind(n, from, spot);
        if (!n.path || !n.path.length) {
          n.path = null;
          n.wait = 1 + Math.random() * 2;
          continue;
        }
      }

      const [tx, ty, tz] = n.path[0];
      const cible = { x: tx + 0.5, y: ty, z: tz + 0.5 };
      const dx = cible.x - n.pos.x, dz = cible.z - n.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.12) {
        n.pos.x = cible.x; n.pos.z = cible.z; n.pos.y = cible.y;
        n.path.shift();
        if (!n.path.length) { n.path = null; n.wait = 1 + Math.random() * 4; }
        continue;
      }

      const speed = 1.6;
      n.pos.x += (dx / dist) * speed * dt;
      n.pos.z += (dz / dist) * speed * dt;
      n.pos.y += (cible.y - n.pos.y) * Math.min(1, dt * 6);   // dénivelé adouci
      n.yaw = Math.atan2(dx, dz);
      n.moving = true;
    }
  }

  // --- Rendu ---------------------------------------------------------------
  // Les modèles sont chargés à la demande et le rendu se coupe au-delà d'une
  // certaine distance : quatre personnages habillés par un squelette coûtent
  // cher sur un téléphone.
  const VISIBLE_DIST = 42;
  let scene = null;
  const loading = new Set();

  function attachScene(s) { scene = s; }

  async function ensureModel(npc) {
    if (npc.node || loading.has(npc.key) || !scene) return;
    if (!BABYLON.SceneLoader ||
        !BABYLON.SceneLoader.IsPluginForExtensionAvailable(".glb")) return;
    loading.add(npc.key);
    try {
      const res = await BABYLON.SceneLoader.ImportMeshAsync(
        "", "assets/models/", npc.model + ".glb", scene);
      const root = new BABYLON.TransformNode("npc_" + npc.key, scene);
      for (const m of res.meshes) {
        if (!m.parent) m.parent = root;
        m.isPickable = false;
        const mat = m.material;
        if (mat && typeof mat.getClassName === "function" &&
            mat.getClassName().indexOf("PBR") >= 0) {
          const std = new BABYLON.StandardMaterial("npcmat", scene);
          const tex = mat.albedoTexture || mat.emissiveTexture;
          if (tex) std.diffuseTexture = tex;
          else if (mat.albedoColor) std.diffuseColor = mat.albedoColor.clone();
          std.specularColor = new BABYLON.Color3(0, 0, 0);
          std.emissiveColor = new BABYLON.Color3(0.16, 0.16, 0.16);
          m.material = std;
        }
      }
      const groups = res.animationGroups || [];
      for (const g of groups) g.stop();
      const pick = words => groups.find(g => words.some(
        w => (g.name || "").toLowerCase().includes(w)));
      npc.anims = { idle: pick(["idle", "repos"]), walk: pick(["walk", "marche"]) };
      npc.node = root;
      npc.meshes = res.meshes;
      if (typeof Shadows !== "undefined") Shadows.addEntity(res.meshes);
      npc.current = null;
      npc.dispose = () => {
        for (const g of groups) { try { g.dispose(); } catch (e) {} }
        for (const m of res.meshes) { try { m.dispose(); } catch (e) {} }
        try { root.dispose(); } catch (e) {}
        npc.node = null;
      };
    } catch (e) {
      console.info("Habitant non chargé (" + npc.model + ") :", e.message || e);
    } finally {
      loading.delete(npc.key);
    }
  }

  function play(npc, key) {
    const g = npc.anims && (npc.anims[key] || npc.anims.idle);
    if (!g || g === npc.current) return;
    if (npc.current) npc.current.stop();
    g.start(true, 1, g.from, g.to, false);
    npc.current = g;
  }

  function render(playerPos) {
    for (const n of npcs) {
      const far = Math.hypot(n.pos.x - playerPos.x, n.pos.z - playerPos.z) > VISIBLE_DIST;
      if (far) { if (n.node) n.node.setEnabled(false); continue; }
      if (!n.node) { ensureModel(n); continue; }
      n.node.setEnabled(true);
      n.node.position.set(n.pos.x, n.pos.y, n.pos.z);
      n.node.rotation.y = n.yaw;
      play(n, n.moving ? "walk" : "idle");
    }
  }
  function save() {
    Save.setHomes(npcs.map(n => ({
      key: n.key, model: n.model,
      pos: [n.pos.x, n.pos.y, n.pos.z],
      home: n.home
    })));
  }

  function load(data) {
    npcs.length = 0;
    if (!Array.isArray(data)) return;
    for (const d of data.slice(0, MAX_NPC)) {
      npcs.push({
        key: d.key, model: d.model, home: d.home || [],
        walkSet: new Set((d.home || []).map(c => c.join(","))),
        pos: new BABYLON.Vector3(d.pos[0], d.pos[1], d.pos[2]),
        yaw: 0, path: null, wait: Math.random() * 3,
        node: null, anims: null
      });
    }
  }

  return { init, attachScene, findRoom, standable, add, removeAll, update, render,
           save, load, MAX_NPC, get list() { return npcs; } };
})();
