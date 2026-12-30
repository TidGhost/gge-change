# GGE Change : site vitrine statique

| Élément | Rôle |
| --- | --- |
| `public/index.html` | Le site public |
| `public/agents/` | La page de saisie des taux, à l'adresse `/agents` |
| `public/mentions-legales.html` | Mentions légales et données personnelles |
| `public/taux.json` | Cours officiels de secours seulement |
| `netlify/` | Partie serveur : connexion, droits, enregistrement des taux |
| `tests/` | Tests (`npm install` puis `npm test`) |

## 1. Mettre le site en ligne (gratuit, 10 minutes)

1. Crée un compte sur **github.com**, puis un dépôt nommé par exemple `gge-change`.
2. Envoie ces fichiers dans le dépôt : bouton « Add file › Upload files », ou en ligne de commande :
   ```
   git init && git add . && git commit -m "Site GGE Change"
   git branch -M main
   git remote add origin https://github.com/TON-COMPTE/gge-change.git
   git push -u origin main
   ```
3. Crée un compte sur **netlify.com** (connexion avec GitHub), puis « Add new site › Import an existing project », choisis le dépôt et clique sur Deploy. Laisse les réglages de build vides.
4. Le site est en ligne sur une adresse du type `gge-change.netlify.app` (renommable dans « Site configuration »).

Chaque modification poussée sur GitHub met le site à jour en moins d'une minute.

## 2. Publier les taux du jour

**Réglage unique :** dans Netlify, « Project configuration › Environment variables », ajoute `CODE_RESPONSABLE` (12 caractères minimum, à garder secret), puis relance un déploiement.

1. Ouvre `/agents`, nom `responsable`, mot de passe : ce code. Ajoute ensuite un compte par agent.
2. Chaque matin, l'agent saisit les prix, vérifie et publie. Le site change sans redéploiement.
3. Même si les prix n'ont pas bougé, il faut republier chaque jour : un taux de la veille n'est plus affiché.

Achat supérieur à la vente : refusé. Écart de plus de 5 % : confirmation demandée. Chaque publication est enregistrée avec le nom de l'agent. Retirer un agent coupe son accès aussitôt. Les aperçus Netlify ont leurs propres données de test.

## 3. Cours officiel

- Euro : parité fixe de 655,957 F CFA. Riyal : calculé via sa parité avec le dollar (3,75).
- USD, GBP, CHF, CAD, CNY : cours de la Banque centrale européenne, chargés automatiquement par le navigateur via le service gratuit `api.frankfurter.dev`, qui reprend les données de la BCE.
- Si ce service ne répond pas, le site utilise `officiel_secours` dans `taux.json`. Tu peux le mettre à jour à la main de temps en temps.

## 4. Réservations

Le formulaire envoie la demande à **Netlify Forms** (gratuit jusqu'à 100 demandes par mois) :

- Les demandes apparaissent dans Netlify, rubrique « Forms », formulaire `reservation`.
- Pour les recevoir par e-mail : « Site configuration › Notifications › Form submission notifications › Email ».
- Hors Netlify, ou en cas d'échec, le client voit son récapitulatif avec un bouton pour appeler l'agence. Aucune demande n'est perdue en silence.

Active d'abord « Forms › Enable form detection », puis relance un déploiement. Les réservations n'apparaissent pas dans `/agents`.

## 5. Nom de domaine (plus tard)

Achète par exemple `ggechange.com` ou un domaine en `.bf`, puis dans Netlify, « Domain management › Add a domain ». Netlify indique les réglages DNS à faire et fournit le HTTPS gratuitement.
