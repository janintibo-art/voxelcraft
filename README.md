# VoxelCraft

Moteur de voxels type Minecraft en Babylon.js, empaqueté en APK Android via Capacitor et GitHub Actions. Aucun asset externe : les textures sont générées par code.

## Sous-systèmes

- Monde infini par chunks 16×64×16, chargés/déchargés autour du joueur (`world.js`).
- Génération procédurale déterministe et seedée : relief (bruit de Perlin en octaves), plages, océans, arbres (`worldgen.js`, `noise.js`).
- Optimisation du rendu : seules les faces en contact avec l'air/l'eau sont maillées, un maillage construit par frame maximum, brouillard limitant la distance de rendu (`chunk.js`).
- Physique simple : AABB, gravité, saut, nage, collisions résolues axe par axe (`player.js`).
- Casser/poser des blocs par raycast voxel DDA, hotbar de 7 blocs (`controls.js`, `main.js`).
- Sauvegarde : seed, blocs modifiés et position du joueur dans `localStorage`, écriture auto toutes les 3 s (`save.js`).

## Contrôles

Mobile : joystick à gauche, glisser à droite pour regarder, boutons ⬆ (saut), ⛏ (casser), 🧱 (poser), hotbar en bas.
Desktop : ZQSD/WASD + souris (clic pour capturer), clic gauche casse, clic droit pose, touches 1–7 pour la hotbar.

## Obtenir l'APK

1. Pousser ce dépôt sur GitHub (voir commandes Termux dans la conversation ou ci-dessous).
2. Onglet **Actions** → workflow **Build APK** → attendre la fin (~5 min).
3. Télécharger l'artefact `voxelcraft-debug-apk`, dézipper, installer `app-debug.apk` (autoriser les sources inconnues).

Le workflow télécharge Babylon.js et l'embarque dans l'APK : le jeu fonctionne hors-ligne.

## Test local rapide (navigateur)

```
cd www && python3 -m http.server 8080
```
Puis ouvrir http://localhost:8080 (Babylon est chargé depuis le CDN en secours).
