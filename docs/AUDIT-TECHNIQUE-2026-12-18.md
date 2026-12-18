# Audit technique CIVORA — 18 décembre 2026

## Périmètre vérifié

Lecture du dépôt `Socrate78/Civera`, branche `main`, commit de référence `8a0a1ae93e2f06d306aae4eea3d69387e3e29eef`.

Cet audit est une inspection statique du code et de la documentation. Aucun test de navigateur, test de charge ou déploiement serveur n'a été exécuté pendant cet audit.

## État réel constaté

### Client principal — `index.html`

- Le point d'entrée `js/main.js` démarre un client Phaser.
- L'état joueur, la progression, les propriétés, les meubles, les véhicules et les quêtes sont sauvegardés dans `localStorage` via `js/core/state.js`.
- Aucun branchement réseau vers le serveur WebSocket n'a été trouvé dans le point d'entrée ni dans le module d'état inspecté.
- Le README confirme que cette version n'a pas encore de vrais autres joueurs ni de comptes.

**Conclusion :** la version principale servie à la racine de GitHub Pages reste une expérience solo locale.

### Prototype 3D — `3d.html`

- Client Three.js séparé, avec caméra isométrique et avatars pixel art.
- `js3d/game3d.js` contient déjà le flux d'inscription/connexion, reprise de session, synchronisation des positions, avatars distants, chat et reconnexion.
- `js3d/net.js` fournit le transport WebSocket.
- `js3d/config.js` exporte actuellement `SERVER_URL = ''`.
- Une URL de serveur peut être passée par le paramètre `?server=`, mais aucun serveur public n'est configuré dans le dépôt.

**Conclusion :** le prototype 3D possède un début d'intégration multijoueur côté client, mais n'est pas raccordé à un serveur public par défaut.

### Serveur — `server/`

- Serveur Node.js utilisant `ws` et le module SQLite intégré de Node (`node:sqlite`).
- Comptes avec pseudo et mot de passe haché par scrypt, sessions, synchronisation des positions et looks, chat local/global/privé, signalements et sauvegarde du profil dans SQLite.
- Le serveur impose Node.js `>=22.13`.
- La documentation indique explicitement qu'il faut un hébergement Node.js distinct de GitHub Pages et un disque persistant pour la base SQLite.

**À vérifier avant mise en production :** démarrage réel sur l'hébergeur cible, persistance du disque après redémarrage, HTTPS/WSS, sauvegardes de base, expiration/révocation des sessions, limites anti-abus et tests multi-clients.

## Incohérences documentaires

- `README.md` décrit correctement le client racine comme solo.
- `docs/ARCHITECTURE.md` dit encore que le serveur multijoueur est « à construire » et décrit Colyseus/PostgreSQL/Supabase, alors qu'un serveur WebSocket + SQLite est présent dans `server/`.
- `docs/ROADMAP.md` marque encore les comptes et la synchronisation multijoueur comme non terminés, ce qui est cohérent avec le fait que le serveur n'est pas déployé et que le client principal Phaser n'est pas raccordé.

## Priorités recommandées

1. **Ne pas remplacer le style ni les assets existants.** Préserver l'identité isométrique Habbo HD déjà présente.
2. Choisir le client cible pour le premier lancement multijoueur : le prototype `3d.html` ou le client principal Phaser. Ne pas fusionner les deux architectures sans plan.
3. Déployer le serveur Node sur un hébergeur compatible Node.js 22.13+ avec stockage SQLite persistant.
4. Configurer une URL `wss://` dans le client 3D et tester avec deux navigateurs/appareils réels.
5. Tester création de compte, connexion, reconnexion, déplacements, chat, véhicules, sauvegarde et collisions/anti-téléportation.
6. Ensuite seulement, concevoir l'intégration multijoueur du client principal Phaser si celui-ci doit devenir la version officielle.

## Risques à ne pas masquer

- « Serveur présent » ne signifie pas « multijoueur en ligne » : l'adresse du serveur est vide et aucun hébergement n'est déclaré.
- Le multijoueur du prototype 3D ne rend pas automatiquement le client Phaser multijoueur.
- Le stockage SQLite doit être persistant ; un système de fichiers éphémère ferait perdre les données lors de certains redéploiements.
- L'audit statique ne prouve pas que le serveur démarre sans erreur ni que toutes les interactions fonctionnent.

## Prochaine étape technique

Créer un environnement de préproduction isolé, déployer le serveur avec disque persistant, puis valider le prototype 3D à deux clients avant toute modification du client principal. Les changements doivent rester sur une branche dédiée et ne pas toucher à `main` tant que les tests ne sont pas concluants.
