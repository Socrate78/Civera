# Héberger CIVORA gratuitement (prototype persistant)

## Choix recommandé : Oracle Cloud Always Free

Pour un serveur Node.js + WebSocket qui doit rester allumé et conserver SQLite, Oracle Cloud Always Free est la piste gratuite la plus adaptée parmi les offres vérifiées le 18 décembre 2026.

La documentation Oracle annonce notamment :
- jusqu'à 2 OCPU et 12 Go de RAM au total pour Ampere A1 (ARM), dans les limites Always Free ;
- jusqu'à 200 Go de stockage Block Volume au total ;
- ces ressources Always Free n'expirent pas, tant qu'elles restent dans les quotas et que le compte respecte les conditions Oracle.

Liens officiels :
- https://www.oracle.com/fr/cloud/free/
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm

### Limites à connaître

- Oracle peut ne pas avoir de capacité disponible dans la région choisie (« out of host capacity »).
- L'inscription demande généralement un moyen de paiement pour vérification. Il faut créer uniquement des ressources explicitement marquées « Always Free » et surveiller l'estimation de coûts.
- Le serveur gratuit est adapté à un prototype et à une petite communauté au départ, pas à une promesse de centaines de joueurs.
- Ne jamais stocker la base SQLite sur un disque temporaire ou dans le conteneur Docker.

## Architecture prévue

- Client web : GitHub Pages (gratuit).
- Serveur : VM Ubuntu ARM64 Oracle Always Free.
- Réseau : HTTPS/WSS via un reverse proxy Caddy.
- Données : SQLite dans un répertoire hôte monté en volume Docker, par exemple `/opt/civora/data`.
- Sauvegardes : copies régulières de `civora.sqlite` hors de la VM ; une base persistante seule n'est pas une sauvegarde.

## Déploiement (à faire après création de la VM)

1. Créer une VM Ampere A1 dans la région d'accueil du compte, en sélectionnant uniquement les ressources étiquetées Always Free.
2. Installer Docker Engine sur Ubuntu ARM64.
3. Cloner le dépôt et choisir la branche de préproduction `fix/session-token-rotation`.
4. Créer le dossier persistant sur la VM : `sudo mkdir -p /opt/civora/data`.
5. Lancer l'image avec un volume monté vers `/var/data` et le port serveur configuré sur `8790`.
6. Configurer un nom de domaine et Caddy pour terminer TLS puis proxyfier les connexions HTTP et WebSocket vers le serveur local.
7. Vérifier `https://<domaine>/health` et connecter le client avec `wss://<domaine>`.
8. Redémarrer la VM et le conteneur, puis vérifier que les comptes et profils sont toujours présents.
9. Mettre en place et tester une restauration de sauvegarde avant d'ouvrir au public.

Ne pas exposer directement le port 8790 sur Internet en production sans TLS. Le reverse proxy doit transmettre les connexions WebSocket.

## Pourquoi pas Render ou Koyeb gratuits ?

- Render Free arrête le service après 15 minutes sans trafic et son système de fichiers est éphémère ; les disques persistants sont réservés aux offres payantes. Son Postgres gratuit expire après 30 jours.
  Documentation : https://render.com/docs/free
- Koyeb Free offre une petite instance de 512 Mo, sans volume persistant, qui s'arrête après une heure sans trafic.
  Documentation : https://www.koyeb.com/docs/reference/instances

Ces offres conviennent aux démonstrations, mais pas à notre serveur SQLite persistant toujours disponible.

## État actuel de CIVORA

Le dépôt contient déjà le serveur WebSocket, SQLite, le contrôle de santé `/health`, le Dockerfile et une configuration Render payante. Le déploiement Oracle n'est pas encore effectué : il nécessite la création du compte et de la VM par le propriétaire du compte. Aucun service cloud n'a été créé et aucun paiement n'a été engagé.
