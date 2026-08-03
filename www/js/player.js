// Physique volontairement simple : AABB du joueur (0.6 x 1.8 x 0.6),
// gravité, saut, résolution des collisions axe par axe contre la grille de voxels.
class Player {
  constructor(world) {
    this.world = world;
    this.pos = new BABYLON.Vector3(8.5, 45, 8.5);
    this.vel = new BABYLON.Vector3(0, 0, 0);
    this.yaw = 0; this.pitch = 0;
    this.onGround = false;
    this.W = 0.3;          // demi-largeur
    this.H = 1.8;          // hauteur
    this.EYE = 1.62;       // hauteur des yeux
    this.SPEED = 4.5;
    this.JUMP = 8.2;
    this.GRAVITY = -23;
    this.STEP = 0.62;      // hauteur franchissable sans sauter
    this.flying = false;   // vol libre, réservé au mode construction
    this.FLY_SPEED = 9;
    this.FLY_RISE = 6.5;
    this.sinking = false;  // demande de descente
  }

  // Cherche un point d'apparition sûr : sol solide, deux blocs d'air au-dessus,
  // hors de l'eau et hors des arbres. Balaye en spirale autour du centre.
  spawn() {
    for (let r = 0; r < 24; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const bx = dx, bz = dz;
          const h = WorldGen.heightAt(bx, bz);
          if (h <= WorldGen.SEA) continue;                 // pas dans l'eau
          const px = bx + 0.5, pz = bz + 0.5, py = h + 1;
          if (!this.collides(px, py, pz)) {
            this.pos.set(px, py, pz);
            this.vel.set(0, 0, 0);
            return;
          }
        }
      }
    }
    this.pos.set(0.5, WorldGen.MAX_H - 2, 0.5);
  }

  eyePos() { return new BABYLON.Vector3(this.pos.x, this.pos.y + this.EYE, this.pos.z); }

  forward() {
    return new BABYLON.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  inWater() {
    return this.world.getBlock(
      Math.floor(this.pos.x), Math.floor(this.pos.y + 0.5), Math.floor(this.pos.z)
    ) === Blocks.B.WATER;
  }

  // L'AABB du joueur recouvre-t-elle un volume solide ?
  // On teste les boîtes réelles du bloc : une dalle n'occupe que sa moitié
  // basse, un poteau qu'un centre étroit.
  collides(px, py, pz) {
    const x0 = Math.floor(px - this.W), x1 = Math.floor(px + this.W);
    const y0 = Math.floor(py),          y1 = Math.floor(py + this.H);
    const z0 = Math.floor(pz - this.W), z1 = Math.floor(pz + this.W);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const id = this.world.getBlock(x, y, z);
          if (!Blocks.isSolid(id)) continue;
          for (const b of Blocks.shapeOf(id)) {
            if (px + this.W > x + b[0] && px - this.W < x + b[3] &&
                py + this.H > y + b[1] && py          < y + b[4] &&
                pz + this.W > z + b[2] && pz - this.W < z + b[5]) return true;
          }
        }
    return false;
  }

  // Hauteur du dessus du volume le plus haut sous les pieds du joueur,
  // dans la limite d'une marche. Sert à gravir dalles et escaliers.
  stepHeight(px, py, pz) {
    const x0 = Math.floor(px - this.W), x1 = Math.floor(px + this.W);
    const z0 = Math.floor(pz - this.W), z1 = Math.floor(pz + this.W);
    const y0 = Math.floor(py - 0.1), y1 = Math.floor(py + this.STEP);
    let top = -Infinity;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const id = this.world.getBlock(x, y, z);
          if (!Blocks.isSolid(id)) continue;
          for (const b of Blocks.shapeOf(id)) {
            if (px + this.W > x + b[0] && px - this.W < x + b[3] &&
                pz + this.W > z + b[2] && pz - this.W < z + b[5])
              top = Math.max(top, y + b[4]);
          }
        }
    return top;
  }

  update(dt, input) {
    dt = Math.min(dt, 0.05);

    if (this.flying) { this.updateFlight(dt, input); return; }

    const water = this.inWater();

    // Direction de déplacement (relative au regard, sur le plan XZ)
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const mx = input.moveX * cos + input.moveY * sin;
    const mz = -input.moveX * sin + input.moveY * cos;
    const speed = water ? this.SPEED * 0.55 : this.SPEED;
    this.vel.x = mx * speed;
    this.vel.z = mz * speed;

    // Gravité / saut / nage
    if (water) {
      this.vel.y += this.GRAVITY * 0.25 * dt;
      this.vel.y = Math.max(this.vel.y, -3);
      if (input.jump) this.vel.y = 3.5;             // remonter
    } else {
      this.vel.y += this.GRAVITY * dt;
      if (input.jump && this.onGround) { this.vel.y = this.JUMP; this.onGround = false; }
    }

    // Déplacement axe par axe (résolution de collision simple et stable).
    // Si l'axe est bloqué mais que l'obstacle tient dans une marche, le joueur
    // la gravit : sans cela, dalles et escaliers seraient infranchissables
    // sans sauter.
    const tryMove = (nx, nz) => {
      if (!this.collides(nx, this.pos.y, nz)) { this.pos.x = nx; this.pos.z = nz; return; }
      if (!this.onGround) return;
      const top = this.stepHeight(nx, this.pos.y, nz);
      if (!isFinite(top)) return;
      const rise = top - this.pos.y;
      if (rise <= 0.001 || rise > this.STEP) return;
      if (this.collides(nx, top + 0.001, nz)) return;
      this.pos.x = nx; this.pos.z = nz; this.pos.y = top + 0.001;
    };

    tryMove(this.pos.x + this.vel.x * dt, this.pos.z);
    tryMove(this.pos.x, this.pos.z + this.vel.z * dt);

    const ny = this.pos.y + this.vel.y * dt;
    if (this.collides(this.pos.x, ny, this.pos.z)) {
      if (this.vel.y < 0) this.onGround = true;
      this.vel.y = 0;
    } else {
      this.pos.y = ny;
      this.onGround = false;
    }

    // Filet de sécurité : chute hors du monde
    if (this.pos.y < -10) this.spawn();
  }

  // Vol libre : aucune gravité, on traverse quand même pas les murs, et le
  // regard commande la montée pour pouvoir survoler un chantier.
  updateFlight(dt, input) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const mx = input.moveX * cos + input.moveY * sin;
    const mz = -input.moveX * sin + input.moveY * cos;
    this.vel.set(mx * this.FLY_SPEED, 0, mz * this.FLY_SPEED);
    if (input.jump) this.vel.y = this.FLY_RISE;
    else if (this.sinking) this.vel.y = -this.FLY_RISE;

    const step = (nx, ny, nz) => {
      if (!this.collides(nx, ny, nz)) { this.pos.set(nx, ny, nz); return true; }
      return false;
    };
    step(this.pos.x + this.vel.x * dt, this.pos.y, this.pos.z);
    step(this.pos.x, this.pos.y, this.pos.z + this.vel.z * dt);
    step(this.pos.x, this.pos.y + this.vel.y * dt, this.pos.z);
    this.vel.y = 0;
    this.onGround = false;
  }

  setFlying(on) {
    this.flying = on;
    this.vel.set(0, 0, 0);
  }

  // Raycast voxel (algorithme DDA d'Amanatides & Woo).
  // Renvoie { hit:{x,y,z}, prev:{x,y,z} } ou null. Portée : 6 blocs.
  raycast(maxDist = 6) {
    const o = this.eyePos(), d = this.forward();
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const stepX = Math.sign(d.x) || 1, stepY = Math.sign(d.y) || 1, stepZ = Math.sign(d.z) || 1;
    const tDX = Math.abs(1 / (d.x || 1e-9)), tDY = Math.abs(1 / (d.y || 1e-9)), tDZ = Math.abs(1 / (d.z || 1e-9));
    let tX = (stepX > 0 ? (x + 1 - o.x) : (o.x - x)) * tDX;
    let tY = (stepY > 0 ? (y + 1 - o.y) : (o.y - y)) * tDY;
    let tZ = (stepZ > 0 ? (z + 1 - o.z) : (o.z - z)) * tDZ;
    let prev = { x, y, z };

    for (let i = 0; i < 100; i++) {
      const t = Math.min(tX, tY, tZ);
      if (t > maxDist) return null;
      prev = { x, y, z };
      if (tX <= tY && tX <= tZ) { x += stepX; tX += tDX; }
      else if (tY <= tZ)        { y += stepY; tY += tDY; }
      else                      { z += stepZ; tZ += tDZ; }
      const b = this.world.getBlock(x, y, z);
      if (b !== Blocks.B.AIR && b !== Blocks.B.WATER)
        return { hit: { x, y, z }, prev };
    }
    return null;
  }

  // Empêche de poser un bloc dans son propre corps
  overlapsPlayer(bx, by, bz) {
    return bx + 1 > this.pos.x - this.W && bx < this.pos.x + this.W &&
           by + 1 > this.pos.y          && by < this.pos.y + this.H &&
           bz + 1 > this.pos.z - this.W && bz < this.pos.z + this.W;
  }
}
