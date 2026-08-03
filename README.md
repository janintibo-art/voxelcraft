# VoxelCraft

Moteur de voxels type Minecraft en Babylon.js, empaqueté en APK Android via Capacitor et GitHub Actions. Aucun asset externe : les textures sont générées par code.

## Sous-systèmes

- Monde infini par chunks 16×64×16, chargés/déchargés autour du joueur (`world.js`).
- Génération procédurale déterministe et seedée : relief (bruit de Perlin en octaves), plages, océans, arbres (`worldgen.js`, `noise.js`).
- Optimisation du rendu : seules les faces en contact avec l'air/l'eau sont maillées, un maillage construit par frame maximum, brouillard limitant la distance de rendu (`chunk.js`).
- Physique simple : AABB, gravité, saut, nage, collisions résolues axe par axe (`player.js`).
- Éclairage : occlusion ambiante par sommet, soleil directionnel et lumière du ciel,
  calculés au maillage (aucun coût à l'affichage). Les faces au soleil tirent vers le
  chaud, celles à l'ombre vers le bleu.
- Mouvement : balancement de marche, amorti d'atterrissage, bloc tenu en main qui
  se balance, éclats projetés à la casse, nuages et surface d'eau animés (`effects.js`).
- 11 blocs avec textures pixel-art dessinées par code, dont verre et eau translucides (`blocks.js`).
- Sable et gravier tombent quand rien ne les soutient (`falling.js`). Les
  déplacements sont regroupés par image : un mur de 200 blocs s'effondre en
  14 images, avec au plus 96 déplacements chacune.
- Habitants : déplacement par recherche de chemin A* sur les cases praticables
  du logis, avec montée et descente d'une marche (`homes.js`).
- Sous-sol : réseau de cavités en bruit 3D, filons de charbon, fer, or et
  diamant selon la profondeur, socle indestructible, obscurité croissante avec
  l'enfouissement (`worldgen.js`).
- Formes non cubiques décrites par des volumes. Vingt-trois matériaux se déclinent en
  dalle, dalle haute, plaque (1/8), panneau (1/4), poutre (1/16) et marche, soit
  322 variantes engendrées automatiquement. Les blocs sont stockés sur seize bits :
  un octet plafonnait à 256 identifiants. La forme se choisit avant de poser et
  s'oriente d'après la face visée : un panneau se plaque contre le mur, une
  poutre suit l'axe de la face. Le maillage, les collisions et l'occlusion
  s'appuient tous sur la même description (`blocks.js`, `chunk.js`).
- Torches : propagation de lumière par parcours en largeur, décroissance d'un
  cran par bloc, arrêtée par les murs. Le maillage retient la plus forte des
  deux sources, ciel ou torche (`chunk.js`).
- Coffres à trouver sous terre : butin déterministe tiré de leur position,
  contenu persistant dès la première ouverture (`chests.js`).
- Casser/poser par raycast voxel DDA, bloc visé surligné, marches gravies
  automatiquement jusqu'à 0,62 bloc.
- Inventaire à 32 emplacements (8 en barre d'action, 24 en sac), piles de 64,
  déplacement en deux touches, rangement automatique, 6 recettes (`inventory.js`,
  `panels.js`). La place est limitée : un sac plein refuse le ramassage.
- Sauvegarde : seed, blocs modifiés et position du joueur dans `localStorage`, écriture auto toutes les 3 s (`save.js`).

## Sauvegarde

Les modifications sont enregistrées par plages : un remplissage de 40 000 cases
tient en 0,1 Ko au lieu de 419. Si l'écriture échoue malgré tout (mémoire du
navigateur pleine), un bandeau orange le signale — sans quoi on continuerait à
bâtir en croyant que tout est conservé.

Plusieurs mondes coexistent (⚙ → Mondes). La sauvegarde de secours exporte le
monde entier sous forme de texte à copier ailleurs, et le réimporte.

## Construire

Mode construction (⚙) : stock illimité, portée doublée, vol libre. La palette
donne accès à tous les blocs.

Matériaux : 23 se déclinent en six formes, dont seize teintes de béton
(⚙ → Teintes). Le remplacement change un matériau en un autre dans la zone en
conservant formes et orientations — retoucher un mur fini ne demande pas de le
redessiner.

Modèles tout faits (⛶ → Modèles) : arbre, arche, colonne, toit à deux pentes,
escalier en colimaçon, muret, fontaine, cabane. Chacun est engendré dans le
matériau tenu en main, puis chargé en mémoire comme une copie ordinaire.

Copier-coller : Copier mémorise la sélection, ↻ Tourner la fait pivoter d'un
quart de tour (panneaux, poutres et marches suivent), ⇆ Miroir la retourne,
Coller la pose au bloc visé. Les cases vides de la copie laissent le décor en place.

Cycle jour/nuit (⚙) : quinze minutes par journée complète, avec lever et
coucher progressifs. L'heure peut être figée ou fixée au matin, midi ou nuit.

Outils de zone (⛶) : ⛏ pose le premier coin, ▣ le second, puis Remplir, Coque,
Murs, Sol ou Vider s'appliquent au volume entier. Une maison de 9 × 4 × 7 se
monte en douze gestes au lieu de deux cent dix poses. Douze opérations sont
annulables (↶).

## Ombres portées

Désactivées par défaut (⚙ → Ombres portées) : c'est le seul poste capable de
faire chuter la fréquence d'images, la scène devant être rendue une seconde fois
depuis le soleil. Trois garde-fous : seuls les chunks à deux de distance
projettent, la carte d'ombre suit le joueur au lieu de couvrir tout le monde, et
la direction du soleil reprend celle déjà cuite dans les couleurs de sommets,
faute de quoi les ombres tomberaient du mauvais côté.

## Sons

Entièrement synthétisés, sans aucun fichier audio : le timbre suit le matériau
(la pierre claque, la terre étouffe, le bois résonne, le verre tinte) et les
variantes de forme héritent du timbre de leur matériau.

## Contrôles

Mobile : joystick à gauche, glisser à droite pour regarder, boutons ▲ (saut), ⛏ (casser), ▣ (poser), ⚒ (fabriquer). Maintenir ⛏ ou ▣ répète l'action.
Desktop : ZQSD/WASD, souris (clic pour capturer), clic gauche casse, clic droit pose, molette ou 1–0 pour la hotbar, E pour la fabrication.

## Fabrication

1 Bois → 4 Planches · 2 Sable → 1 Verre · 4 Terre → 1 Brique · 4 Pierre taillée → 1 Pierre lisse · 1 Pierre → 4 Pierre taillée · 4 Planches → 1 Rondin

Casser un bloc l'ajoute à l'inventaire (la pierre donne de la pierre taillée, l'herbe donne de la terre). Poser le consomme.

## Obtenir l'APK

1. Pousser ce dépôt sur GitHub (voir commandes Termux dans la conversation ou ci-dessous).
2. Onglet **Actions** → workflow **Build APK** → attendre la fin (~5 min).
3. Télécharger l'artefact `voxelcraft-debug-apk`, dézipper, installer `app-debug.apk` (autoriser les sources inconnues).

Le workflow télécharge Babylon.js et l'embarque dans l'APK : le jeu fonctionne hors-ligne.

## Personnages et habitants

Dix personnages sélectionnables en jeu (bouton ☺), chargés à la demande.

Une construction fermée et couverte peut accueillir un habitant : se placer
dedans, puis ⚙ → « Inviter un habitant ». La pièce est reconnue par remplissage
de proche en proche depuis les pieds du joueur ; la propagation s'arrête aux
cases exposées au ciel, ce qui autorise une porte ou des fenêtres mais refuse un
pan de mur manquant. Quatre habitants au plus, affichés à moins de 42 blocs.
Les modèles Meshy ne livrent que Walk et Run : `tools/build_characters.py`
synthétise Idle, Jump, Fall, Mine et Swim en recombinant des poses réelles du
squelette, recale les pieds au sol par cinématique directe, supprime le
déplacement de la racine et ramène la texture de 6,5 Mo à 0,3 Mo.

## Assets

Intégrés : 20 textures de blocs (`www/assets/textures/`), habillage d'interface
(`www/assets/ui/`), personnage animé (`www/assets/models/player.glb`), icône et
écran de démarrage Android (`assets/`).

L'atlas est réassemblé à chaque compilation par `tools/build_atlas.py`. Les
emplacements 20 à 23 (établi, fourneau) sont encore générés par le code : y
déposer `20_crafting_top.png` et suivants suffit à les remplacer, sans toucher
au code. Spécifications : `docs/ASSETS.md`.

## Test local rapide (navigateur)

```
cd www && python3 -m http.server 8080
```
Puis ouvrir http://localhost:8080 (Babylon est chargé depuis le CDN en secours).
