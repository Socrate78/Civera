# Architecture CIVORA

## Choix technique

Objectif : un monde social RP en pixel art isométrique, jouable **dans le navigateur** sur iPhone, Android et PC, puis en applications, avec un seul compte et une seule progression.

- **Web (Phaser, puis TypeScript) — choix actuel**
  - Pour : lien direct sans installation sur iPhone, Android et PC ; un seul client ; très adapté à la 2D isométrique et au pixel art ; publication en PWA puis sur les stores via un wrapper (Capacitor).
  - Contre : pas de 3D ; il faut soigner les performances sur les vieux téléphones.
- **Godot 4**
  - Pour : excellent en 2D et pixel art, exports natifs gratuits, open source.
  - Contre : l'export web est plus lourd à charger dans Safari iOS ; il faudrait réécrire le prototype.
- **Unity**
  - Pour : écosystème énorme, exports mobiles solides.
  - Contre : versions WebGL lourdes et lentes sur navigateur mobile ; licence commerciale.
- **Unreal Engine 5**
  - Pour : rendu 3D haut de gamme.
  - Contre : pas pensé pour la 2D pixel art, pas d'export navigateur ; inadapté ici.

**Décision** : on garde le client web (Phaser 3), car l'accès immédiat par lien sur iPhone est une exigence centrale et le style isométrique 2D n'a pas besoin d'un moteur 3D. Le passage à TypeScript + un bundler (Vite) est prévu quand le code grossira. Godot reste l'alternative sérieuse si un jour on vise des applis natives d'abord.

## Client (ce dépôt)

```
index.html            interface (HUD) + chargement
css/civora.css        design system de l'interface
assets/manifest.json  liste de toutes les ressources
js/main.js            démarrage Phaser
js/core/state.js      état joueur, sauvegarde locale, quêtes
js/core/iso.js        projection isométrique, profondeur, orientation
js/core/pathfinding.js grille de collisions + A*
js/world/avatar.js    avatar multi-couches, animations, émotes
js/world/paint.js     outils de dessin iso (décor provisoire)
js/world/furniture.js catalogue de mobilier
js/world/rooms.js     définitions des pièces + construction
js/scenes/BootScene.js chargement du manifeste et des ressources
js/scenes/RoomScene.js jeu dans une pièce (déplacement, PNJ, interactions)
js/ui/hud.js          interface, panneaux, chat, commandes /me /do /ooc
```

Modules ES natifs : aucun outil de build nécessaire, GitHub Pages sert les fichiers tels quels.

## Serveur multijoueur (code présent, déploiement restant)

Un premier serveur multijoueur Node.js + WebSocket + SQLite existe dans `server/`. Il ne faut pas le confondre avec un service déjà en ligne : aucune adresse WSS de production n'est configurée et `js3d/config.js` laisse `SERVER_URL` vide.

- **Client principal Phaser** : `index.html` et `js/` restent une expérience locale avec sauvegarde navigateur. Ils ne sont pas encore raccordés à ce serveur.
- **Prototype 3D** : `3d.html` et `js3d/` contiennent le client qui sait se connecter au serveur, créer un compte, reprendre une session, afficher les joueurs distants et échanger des messages.
- **Serveur** : `server/index.js` gère les comptes, les sessions, la présence, les positions, les looks, les véhicules, le chat et les signalements. SQLite stocke les comptes et profils dans le dossier `DATA_DIR`.
- **Déploiement** : GitHub Pages sert les fichiers statiques, mais pas le processus Node.js. Le serveur doit être hébergé séparément avec Node.js 22.13+ et un stockage persistant pour SQLite. En production, le client HTTPS doit utiliser une URL `wss://`.

### Points à valider avant d'ouvrir le multijoueur au public

1. Démarrage réel sur l'hébergeur cible, compatibilité Node/SQLite et persistance après redémarrage.
2. Connexion de deux appareils et tests compte, reprise de session, déplacement, chat, look, véhicule et sauvegarde.
3. Gestion des déconnexions, sessions expirées, abus, signalements et restauration de sauvegarde.
4. Vérification des collisions et des limites de déplacement côté serveur : la validation actuelle des coordonnées ne remplace pas encore une validation complète du chemin sur la carte.
5. Tests de charge et surveillance avant d'annoncer une capacité maximale de joueurs.

Le premier client à connecter et tester est le prototype 3D. Le raccordement du client Phaser principal est un chantier distinct ; il ne faut pas annoncer un monde unique partagé tant que cette intégration n'est pas faite.

## Coûts à prévoir (ordres de grandeur, à confirmer avant de commander)

- Hébergement du jeu (fichiers) : GitHub Pages, gratuit.
- Serveur temps réel : un petit serveur virtuel (VPS) suffit pour démarrer, de l'ordre de quelques euros à une vingtaine d'euros par mois selon la taille.
- Base de données + authentification : les offres gratuites des services gérés suffisent pour un prototype ; des frais apparaissent quand le nombre de joueurs grandit.
- Nom de domaine : environ 10 à 15 € par an.

Rien n'est installé ni payé tant que ces étapes n'ont pas été validées.

## Sécurité

Aucun secret (clé d'API, mot de passe de base de données) dans le dépôt ni dans le JavaScript public. Les soldes, récompenses et droits seront décidés par le serveur.
