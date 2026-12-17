# CIVORA — LIVE ANOTHER LIFE

Prototype web mobile d'un jeu social RP isométrique. Le dépôt est publié avec GitHub Pages : https://socrate78.github.io/Civera/

## Lancer
Ouvrir le lien ci-dessus dans Safari, Chrome ou un navigateur de bureau. Sur mobile, toucher le sol pour se déplacer. Sur ordinateur, utiliser ZQSD ou les flèches. Approcher un PNJ puis utiliser **INTERAGIR**.

## Ce qui est présent dans cette version
- Scène isométrique Atrium, mobilier, décor architectural et PNJ.
- Déplacement tactile / souris et clavier.
- Progression XP, niveaux, monnaie et trois missions de démonstration.
- Identité joueur (nom affiché), inventaire local et boutique avec monnaie fictive.
- Fenêtre de discussion locale de démonstration.
- Sauvegarde locale dans le navigateur (localStorage).

## Limites à connaître
Cette version est un **prototype solo**. Le chat ne transmet aucun message à d'autres joueurs. Les achats sont fictifs. La sauvegarde reste sur le navigateur et l'appareil utilisés. Il n'y a pas encore de comptes, de serveur multijoueur, de synchronisation des personnages, de monde persistant, de paiement réel ni d'application native iOS/Android. La scène et les personnages sont encore dessinés en code : la planche d'avatar de référence n'est pas encore intégrée comme véritable spritesheet animée.

Le rendu actuel n'est donc pas encore le niveau artistique final demandé. Pour atteindre ce résultat, il faut créer et intégrer de vrais spritesheets cohérents (personnages, directions, animations, vêtements, objets), des tuiles isométriques, puis valider le rendu sur iPhone.

## Prochaines étapes de production
Voir [ROADMAP.md](docs/ROADMAP.md) et [ARCHITECTURE.md](docs/ARCHITECTURE.md). Ordre recommandé : pipeline d'assets et sprites animés, salles/objets interactifs, personnalisation réelle, puis backend multijoueur et publication mobile.
