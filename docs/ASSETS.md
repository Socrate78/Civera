# Pipeline des ressources CIVORA

## Personnages (format actuel)

Un « corps » = une planche PNG de 9 images × 4 lignes, images de **180 × 270 px**, pieds sur la ligne y = 267 :

- ligne 1 face (sud), ligne 2 profil droit (est), ligne 3 dos (nord), ligne 4 profil gauche (ouest) ;
- colonne 1 : pose immobile ; colonnes 2 à 9 : les 8 temps du cycle de marche.

Chaque corps a un **masque** de même taille, en niveaux de gris opaques : 60 = peau, 120 = cheveux/barbe, 180 = haut, 240 = bas, 0 = le reste (chaussures, accessoires). Le jeu recolore à la volée (teint, cheveux, haut, bas) : une seule planche donne des centaines de personnages.

`tools/walk.py` fabrique la planche de marche et le masque à partir d'une planche 4 directions (une pose par direction), en animant séparément jambes et buste. C'est le maximum propre qu'on peut tirer d'une seule pose. Pour une marche de qualité AAA, il faut des images de marche dessinées.

### Ce qu'il faut générer pour la qualité finale (femme, coupes, vraie marche)

Pour chaque nouveau corps (par ex. « femme cheveux longs ») : une planche au **même cadrage que la planche de Sofian** (même taille de personnage, même angle de vue 3/4 isométrique, fond transparent, pixel art HD), avec :

1. les 4 directions immobiles (face, profil droit, dos, profil gauche) ;
2. idéalement 6 à 8 images de marche par direction (cycle complet, pied gauche puis pied droit) ;
3. des vêtements de couleur neutre foncée (le jeu les recolore).

Exemple de consigne pour un générateur d'images : « Pixel art HD, personnage [femme, cheveux longs ondulés], vue isométrique 3/4 comme un jeu social type hôtel virtuel, planche de sprites sur fond transparent, 4 directions (face, profil droit, dos, profil gauche) alignées sur une ligne, même taille et même position des pieds sur chaque vue, hoodie noir, jogging noir, baskets blanches, contours nets, aucun logo de marque. »

Déposer les PNG dans `assets/avatars/source/` : je les découpe, j'en tire la marche et le masque, et je les branche dans la création de personnage.


Toutes les ressources sont déclarées dans `assets/manifest.json`. Le code ne contient aucun chemin d'image en dur : ajouter un avatar, une tenue ou un meuble = déposer un PNG + une entrée dans le manifeste.

## Avatars

Format actuel (planche à 4 vues, une frame par vue) :

- PNG transparent, frames de **256 × 384 px** côte à côte.
- Ordre des frames : `0 = face (sud)`, `1 = profil droit (est)`, `2 = dos (nord)`, `3 = profil gauche (ouest)`.
- Les pieds sont posés sur la ligne `footY` (380 px) : c'est le point d'ancrage au sol.
- `scale` règle la taille à l'écran (0,34 → environ 130 px de haut).

Exemple d'entrée :

```json
"sofian": {
  "image": "assets/avatars/sofian/sofian-4dir.png",
  "frameWidth": 256, "frameHeight": 384, "footY": 380, "scale": 0.34,
  "directions": { "south": 0, "east": 1, "north": 2, "west": 3 },
  "animations": {}
}
```

### Ajouter une vraie marche animée

Aujourd'hui, la marche est **procédurale** (rebond + balancement) parce que la planche n'a qu'une pose par direction. Dès qu'une planche contient plusieurs poses, il suffit de les déclarer :

```json
"animations": {
  "walk_south": { "frames": [4, 5, 6, 7, 8, 9], "fps": 10 },
  "walk_east":  { "frames": [10, 11, 12, 13, 14, 15], "fps": 10 },
  "walk_north": { "frames": [16, 17, 18, 19, 20, 21], "fps": 10 },
  "walk_west":  { "frames": [22, 23, 24, 25, 26, 27], "fps": 10 },
  "idle_south": { "frames": [0, 28], "fps": 2 }
}
```

Le moteur bascule automatiquement sur ces animations : la marche procédurale ne sert que si l'animation manque. Recommandé : 6 à 8 frames par direction, même cadrage et même `footY` sur toutes les frames.

Un atlas JSON (TexturePacker, Aseprite) est aussi accepté : ajouter `"atlas": "chemin/atlas.json"` dans l'entrée.

### Personnalisation par couches

`Avatar` empile plusieurs couches qui partagent la même frame : `layers: ['corps-peau-3', 'cheveux-boucles', 'haut-hoodie-noir', 'bas-cargo', 'chaussures-basket']`. Pour que cela fonctionne, chaque couche doit être dessinée sur **la même grille de frames** que le corps (même taille, même ancrage, même ordre). C'est la condition pour proposer coiffure, barbe, teint, hauts, bas, chaussures et accessoires séparés.

Les tenues actuelles des PNJ (`assets/avatars/npc/*.png`) sont des recolorations automatiques de la planche de Sofian, en attendant leurs propres personnages.

## Mobilier

Le mobilier du lobby est dessiné en code (`js/world/furniture.js`) puis « cuit » en textures au chargement : provisoire mais sans coût par frame. Pour le remplacer par du pixel art :

```json
"furniture": {
  "sofa": { "image": "assets/furniture/sofa.png", "originX": 0.5, "originY": 1 }
}
```

L'image est ancrée sur le coin avant de l'emprise au sol (le point le plus bas du losange). Les collisions, la profondeur et les interactions restent gérées par le catalogue, sans rien changer d'autre.

## Pièces

Une pièce est une donnée (`js/world/rooms.js`, objet `ROOMS`) : taille de la grille, point d'apparition, liste de meubles avec positions, PNJ, éclairages. Les murs et le sol du lobby sont aussi dessinés en code ; ils pourront être remplacés par des tuiles PNG de la même manière.

## Ancien fichier SVG

`assets/civora-avatars.svg` n'est plus chargé. Phaser convertit un SVG en image à sa taille déclarée avant de le découper, ce qui fonctionne mais donne un rendu flou une fois agrandi et varie selon les navigateurs, notamment sur Safari iOS. Le jeu utilise désormais uniquement des PNG.

## Logos de marques

La planche de Sofian montre des baskets avec un logo de marque reconnaissable. Pour une sortie publique ou commerciale, il faudra le remplacer par un motif original.
