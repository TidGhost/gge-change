# GGE Change : site vitrine statique

Ce dossier contient tout le site, sans base de données ni serveur à gérer.

| Fichier | Rôle |
| --- | --- |
| `index.html` | Le site (une seule page, mobile d'abord, mode clair et sombre) |
| `taux.json` | **Les taux GGE du jour**, le seul fichier à modifier au quotidien |
| `favicon.svg` | L'icône (les deux G) |
| `netlify.toml` | Réglages Netlify (pas de cache sur `taux.json`) |
| `robots.txt` | Autorise Google à référencer le site |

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

Ouvre `taux.json` sur GitHub (ça marche aussi depuis un téléphone), clique sur le crayon, modifie, puis « Commit changes ».

```json
"publie_le": "2026-10-27T08:15",
"gge": {
  "USD": { "rachat": 575, "vente": 598, "stock": true },
  ...
}
```

- `rachat` : prix auquel l'agence rachète 1 unité (en F CFA). `vente` : prix auquel elle la vend.
- Laisse `null` si le taux n'est pas fixé : le site affiche alors « taux donné en agence ». Ne jamais mettre un taux inventé.
- `"stock": false` affiche « indisponible » à la vente.
- `publie_le` : date et heure de la saisie, affichées sur le site.
- Facultatif, pour la courbe : ajoute chaque jour une ligne dans `historique`, par exemple
  `{ "d": "2026-10-27", "rachat": { "USD": 575 }, "vente": { "USD": 598 } }`.

Attention aux virgules : un fichier mal formé ne casse pas le site, mais les taux GGE ne s'affichent plus. Pour vérifier, colle le contenu sur jsonlint.com.

## 3. Cours officiel

- Euro : parité fixe de 655,957 F CFA. Riyal : calculé via sa parité avec le dollar (3,75).
- USD, GBP, CHF, CAD, CNY : cours de la Banque centrale européenne, chargés automatiquement par le navigateur via le service gratuit `api.frankfurter.dev`, qui reprend les données de la BCE.
- Si ce service ne répond pas, le site utilise `officiel_secours` dans `taux.json`. Tu peux le mettre à jour à la main de temps en temps.

## 4. Réservations

Le formulaire envoie la demande à **Netlify Forms** (gratuit jusqu'à 100 demandes par mois) :

- Les demandes apparaissent dans Netlify, rubrique « Forms », formulaire `reservation`.
- Pour les recevoir par e-mail : « Site configuration › Notifications › Form submission notifications › Email ».
- Hors Netlify, ou en cas d'échec, le client voit son récapitulatif avec un bouton pour appeler l'agence. Aucune demande n'est perdue en silence.

Il n'y a pas de suivi de demande en ligne ni d'espace agence : ça demanderait une base de données. Ce sera la prochaine étape, si besoin.

## 5. À compléter avant d'en parler autour de toi

Dans `index.html`, cherche les crochets `[` :

- `[Adresse de l'agence]`
- `[Horaires d'ouverture]`
- `[numéro d'agrément]`

## 6. Nom de domaine (plus tard)

Achète par exemple `ggechange.com` ou un domaine en `.bf`, puis dans Netlify, « Domain management › Add a domain ». Netlify indique les réglages DNS à faire et fournit le HTTPS gratuitement.
