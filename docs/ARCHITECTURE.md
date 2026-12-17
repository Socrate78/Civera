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

## Serveur multijoueur (à construire — rien n'est simulé côté client)

- **Serveur temps réel autoritaire** : Colyseus (Node.js), un « room » Colyseus par pièce du jeu. Il reçoit les intentions (aller en x,y ; dire ; émote), valide (collisions, distance, anti-spam) et diffuse les états.
- **Base de données** : PostgreSQL (comptes, personnages, inventaires, monnaies, appartements, mobilier placé, journaux de transactions).
- **Authentification** : e-mail + mot de passe ou connexion Apple/Google, via un service géré (par exemple Supabase Auth) pour ne pas stocker les mots de passe soi-même.
- **Économie** : toute transaction (achat, récompense, échange) est validée et enregistrée côté serveur ; le navigateur n'est jamais cru sur parole.
- **Modération** : filtre de chat, limites de débit, signalements, sanctions, journaux d'administration.

Côté client, `RoomScene` est déjà découpé pour que le joueur local envoie des intentions (`walkTo`, `say`, `playEmote`) : il suffira de les transmettre au serveur et d'afficher les autres joueurs avec la même classe `Avatar`.

### Coûts à prévoir (ordres de grandeur, à confirmer avant de commander)

- Hébergement du jeu (fichiers) : GitHub Pages, gratuit.
- Serveur temps réel : un petit serveur virtuel (VPS) suffit pour démarrer, de l'ordre de quelques euros à une vingtaine d'euros par mois selon la taille.
- Base de données + authentification : les offres gratuites des services gérés suffisent pour un prototype ; des frais apparaissent quand le nombre de joueurs grandit.
- Nom de domaine : environ 10 à 15 € par an.

Rien n'est installé ni payé tant que ces étapes n'ont pas été validées.

## Sécurité

Aucun secret (clé d'API, mot de passe de base de données) dans le dépôt ni dans le JavaScript public. Les soldes, récompenses et droits seront décidés par le serveur.
