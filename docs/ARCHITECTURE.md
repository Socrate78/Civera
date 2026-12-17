# Architecture cible CIVORA

## Client
- Phaser 3 pour le rendu 2D et les scènes.
- Grille isométrique et navigation par destination (tap/clic) avec recherche de chemin.
- Tilemaps et atlases de sprites séparés du code.
- Entités de jeu : Avatar, PNJ, mobilier interactif, portes, zones et objets.
- UI mobile responsive : profil, inventaire, boutique, journal, chat et carte.

## Pipeline artistique
1. Produire une spritesheet originale d'avatar isométrique avec vues cohérentes (avant, arrière, côtés et diagonales).
2. Définir une grille de frames et un atlas JSON ; documenter les points d'ancrage et les hitboxes.
3. Décliner animations idle, marche, interaction et emotes.
4. Produire des vêtements/accessoires par couches compatibles avec chaque animation.
5. Créer les tilesets de sol, murs, portes, fenêtres et mobilier avec palette et éclairage cohérents.
6. Charger les assets via un manifeste central et contrôler leur poids pour Safari iPhone.

La planche de concept ne doit pas être utilisée comme une image aplatie à la place d'un avatar animé : elle sert de référence pour produire les frames séparées.

## Serveur multijoueur (phase ultérieure)
- Serveur temps réel autoritaire (par exemple Colyseus ou Nakama).
- Authentification et profils persistants.
- Salles et instances ; synchronisation position, direction, emotes et état des objets.
- Chat avec validation, limites de débit et outils de modération.
- Inventaire, monnaie et transactions validés côté serveur.
- Sauvegardes et journalisation.

## Sécurité et cohérence
Le navigateur ne doit jamais décider seul des soldes, récompenses ou droits. Toute progression en ligne et toute transaction devront être validées par le serveur. Ne pas stocker de secret serveur dans le dépôt GitHub ou dans le JavaScript public.

## Publication
GitHub Pages héberge le prototype statique. Un backend distinct est nécessaire pour le multijoueur. La publication iOS/Android viendra après stabilisation du client web (PWA puis wrapper natif si nécessaire).
