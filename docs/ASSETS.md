# Assets à fournir — VoxelCraft

Tout est optionnel. Chaque fichier absent est remplacé par le rendu généré par code, donc tu peux livrer les lots dans l'ordre que tu veux, un par un, sans jamais casser le build.

---

## 1. Textures de blocs

**Destination :** `www/assets/textures/`
**Nommage :** `NN_nom.png` — le nombre `NN` donne la position dans l'atlas, c'est lui qui compte. Le nom qui suit est libre.
**Assemblage :** automatique à chaque push (`tools/build_atlas.py` fabrique `www/assets/atlas.png` en 256×256).

**Format exigé pour chaque fichier :**

| Critère | Valeur |
|---|---|
| Dimensions | 1024 × 1024 px, carré strict |
| Format | PNG 24 bits, **sans canal alpha** |
| Style | pixel art, grille 32 × 32 visible (chaque pixel logique = carré de 32 px) |
| Bords | sans couture : bord gauche raccord avec le droit, haut avec bas |
| Cadrage | la texture remplit toute l'image, projection à plat, aucune perspective |
| Lumière | éclairage uniforme, aucune ombre portée, aucun reflet directionnel |
| Effets | pas de flou, pas de dégradé lissé, pas de vignettage, pas de cadre |

Le moteur réduit ensuite en 32 × 32. Si le pixel art est net, la réduction est exacte ; si l'image est photoréaliste ou floue, le résultat sera de la bouillie. **La netteté des pixels compte plus que le détail.**

---

### Lot 1 — Blocs de base (10 images)

Fichiers attendus :
`00_grass_top.png` `01_grass_side.png` `02_dirt.png` `03_stone.png` `04_cobblestone.png` `05_sand.png` `06_log_side.png` `07_log_top.png` `08_leaves.png` `10_planks.png`

**Texte à copier :**

```
Série de 10 textures de blocs pour un jeu de voxels, style pixel art.

Contraintes identiques pour les 10 images :
- 1024x1024 pixels, carré, PNG sans transparence
- pixel art sur une grille de 32x32 pixels logiques, chaque pixel logique
  est un carré uni de 32x32 px, bords parfaitement nets, aucun anti-aliasing
- texture sans couture (tileable) : le bord gauche raccorde avec le bord
  droit, le bord haut avec le bord bas
- vue de face à plat, projection orthogonale, la texture remplit toute
  l'image, aucune perspective, aucun objet posé dessus
- éclairage plat et uniforme, aucune ombre portée, aucun reflet, aucun
  dégradé lissé, aucune bordure ni cadre
- palette commune aux 10 images, saturation moyenne, ambiance diurne

1. Herbe vue de dessus : verts moyens variés, brins irréguliers, mousse
2. Bloc de terre vu de côté avec une bande d'herbe verte sur le tiers
   supérieur seulement, terre brune en dessous, transition irrégulière
3. Terre nue brune, granuleuse, quelques cailloux et racines
4. Pierre grise lisse, veines sombres discrètes, grain minéral fin
5. Pierre taillée : galets gris irréguliers assemblés, joints sombres
6. Sable beige clair, grain fin, quelques ondulations
7. Tronc de chêne vu de côté : écorce brune, veines verticales, écorce
   rugueuse, deux bandes horizontales plus sombres en haut et en bas
8. Tronc de chêne vu du dessus : anneaux de croissance concentriques,
   bois clair, cœur légèrement plus sombre
9. Feuillage de chêne dense : verts foncés variés, petits trous sombres
   laissant voir à travers, feuilles serrées
10. Planches de bois : quatre lames horizontales égales, joints sombres
    entre elles, veines et nœuds bruns
```

---

### Lot 2 — Blocs de construction et minerais (10 images)

Fichiers attendus :
`11_bricks.png` `12_glass.png` `13_gravel.png` `14_coal_ore.png` `15_iron_ore.png` `16_gold_ore.png` `17_diamond_ore.png` `18_bedrock.png` `19_snow.png` `09_water.png`

**Texte à copier :**

```
Série de 10 textures de blocs pour un jeu de voxels, style pixel art.

Contraintes identiques pour les 10 images :
- 1024x1024 pixels, carré, PNG sans transparence
- pixel art sur une grille de 32x32 pixels logiques, chaque pixel logique
  est un carré uni de 32x32 px, bords parfaitement nets, aucun anti-aliasing
- texture sans couture (tileable) sur les quatre bords
- vue de face à plat, projection orthogonale, la texture remplit toute
  l'image, aucune perspective
- éclairage plat et uniforme, aucune ombre portée, aucun reflet, aucun
  dégradé lissé, aucune bordure ni cadre
- palette commune aux 10 images, saturation moyenne

1. Mur de briques rouges : rangées décalées d'une demi-brique, joints
   gris clair réguliers, briques légèrement irrégulières
2. Vitre : surface bleu très pâle presque blanche, cadre clair sur les
   quatre bords, un unique reflet diagonal, opaque (la transparence est
   gérée par le moteur, pas par l'image)
3. Gravier : petits cailloux gris et beiges de tailles variées, serrés
4. Minerai de charbon : fond de pierre grise identique à la pierre du
   lot 1, avec quatre à six amas noirs anguleux répartis
5. Minerai de fer : même fond de pierre grise, amas beige orangé clair
6. Minerai d'or : même fond de pierre grise, amas jaune doré
7. Minerai de diamant : même fond de pierre grise, amas cyan clair
   en losanges
8. Roche-mère indestructible : gris très sombre, blocs anguleux
   irréguliers, aspect brut et chaotique
9. Neige fraîche vue de dessus : blanc très clair, légères nuances
   bleutées, surface douce et régulière
10. Surface d'eau : bleu moyen, ondulations horizontales douces en
    trois nuances de bleu, motif régulier
```

---

### Lot 3 — Interface et habillage (10 images)

**Destination :** `www/assets/ui/` (sauf mention contraire)
Ces images-là ont chacune leur format propre, contrairement aux textures.

| Fichier | Dimensions | Alpha | Usage |
|---|---|---|---|
| `icon.png` | 1024 × 1024 | non | icône de l'application Android |
| `splash.png` | 2732 × 2732 | non | écran de démarrage (le centre est visible sur tous les écrans) |
| `logo.png` | 1024 × 256 | oui | titre sur l'écran de chargement |
| `btn_break.png` | 256 × 256 | oui | bouton casser |
| `btn_place.png` | 256 × 256 | oui | bouton poser |
| `btn_jump.png` | 256 × 256 | oui | bouton sauter |
| `btn_craft.png` | 256 × 256 | oui | bouton fabrication |
| `slot.png` | 128 × 128 | oui | cadre d'emplacement de la hotbar |
| `sky.png` | 1024 × 512 | non | dégradé de ciel |
| `clouds.png` | 512 × 512 | oui | nuages, sans couture |

**Texte à copier :**

```
Série de 10 éléments d'interface pour un jeu mobile de construction en
voxels, style pixel art cohérent avec des blocs cubiques.

Contraintes communes :
- PNG, bords nets, aucun anti-aliasing sur les contours pixel art
- les éléments d'interface sont sur fond parfaitement transparent
- aucun texte, aucun mot, aucune lettre dans les images
- palette : bruns terre, verts mousse, gris pierre, un accent jaune doré
- lisibles en très petite taille, formes simples et contrastées

1. icon.png, 1024x1024, fond opaque : icône d'application, un bloc de
   terre à sommet herbeux vu en perspective isométrique, sur un fond
   bleu ciel uni, marges généreuses autour du bloc
2. splash.png, 2732x2732, fond opaque : écran de démarrage, paysage de
   voxels très simple et centré (quelques collines cubiques, deux arbres
   cubiques, ciel bleu dégradé), le sujet reste dans le carré central
   car les bords sont rognés selon les écrans
3. logo.png, 1024x256, fond transparent : emblème pictural sans aucune
   lettre, une pioche croisée avec un bloc cubique, style pixel art
4. btn_break.png, 256x256, fond transparent : pictogramme de pioche
   blanche, trait épais, silhouette pleine, centré
5. btn_place.png, 256x256, fond transparent : pictogramme de cube plein
   blanc vu en isométrie, trait épais, centré
6. btn_jump.png, 256x256, fond transparent : pictogramme de flèche
   blanche vers le haut, trait épais, centré
7. btn_craft.png, 256x256, fond transparent : pictogramme d'établi ou de
   marteau et enclume, blanc, trait épais, centré
8. slot.png, 128x128, fond transparent : cadre carré vide d'emplacement
   d'inventaire, bordure en pixel art de 8 pixels d'épaisseur, intérieur
   transparent, style bois sombre
9. sky.png, 1024x512, fond opaque : dégradé vertical de ciel diurne,
   bleu profond en haut vers bleu très pâle en bas, aucun nuage, aucun
   objet, dégradé par bandes franches et non lissé
10. clouds.png, 512x512, fond transparent : nuages blancs cubiques épars
    sur fond transparent, motif sans couture sur les quatre bords, vus
    du dessous
```

---

## 2. Personnage 3D

**Destination :** `www/assets/models/player.glb`

Le chargement est déjà écrit et se déclenche tout seul dès que le fichier existe. Un bouton œil apparaît alors en haut à droite pour basculer entre vue subjective et vue à la troisième personne.

### Format

| Critère | Valeur |
|---|---|
| Format | glTF 2.0 binaire (`.glb`), textures embarquées |
| Poids | 3 Mo maximum |
| Géométrie | 8 000 triangles maximum, un seul maillage si possible |
| Matériaux | un seul, PBR metallic-roughness |
| Textures | un atlas 512 × 512 ou 1024 × 1024, embarqué dans le `.glb` |
| Squelette | humanoïde, 40 os maximum, 4 poids d'influence maximum par sommet |
| Orientation | debout, **regard vers +Z**, Y vers le haut |
| Origine | entre les pieds, au niveau du sol (Y = 0) |
| Échelle | 1 unité = 1 mètre ; hauteur libre, le moteur remet à 1,8 automatiquement |
| Transformations | appliquées (échelle 1, rotation 0) avant export |

### Animations

Toutes **sur place**, sans déplacement de la racine — le moteur gère le déplacement. 30 images par seconde, en boucle sauf mention contraire.

| Nom de l'animation | Durée indicative | Boucle | Détail |
|---|---|---|---|
| `Idle` | 2 – 4 s | oui | respiration, léger balancement |
| `Walk` | 1 s | oui | cycle complet, deux pas |
| `Run` | 0,7 s | oui | cycle complet, buste penché |
| `Jump` | 0,5 s | non | impulsion, jambes repliées |
| `Fall` | 1 s | oui | en l'air, bras écartés |
| `Mine` | 0,6 s | non | coup de pioche du bras droit vers l'avant |
| `Swim` | 1,5 s | oui | brasse à l'horizontale |

Les noms sont reconnus sans distinction de casse, et les variantes françaises passent aussi (`marche`, `course`, `saut`, `chute`, `nage`, `repos`, `frappe`). Une seule animation reconnue suffit pour démarrer : les manquantes retombent sur `Idle`.

### Pièges à éviter

- Pas d'animation en T-pose comme première piste : elle serait prise pour `Idle`.
- Pas de root motion : le personnage glisserait par rapport à sa position réelle.
- Pas de squelette Mixamo non nettoyé si le modèle dépasse 3 Mo — décimer d'abord.
- Vérifier l'export avec toutes les pistes cochées : Blender n'exporte que l'action active si « Push down » n'a pas été fait dans le NLA.

Format d'échange accepté si tu n'as pas de `.glb` : `.fbx` ou `.blend`, je convertis.
