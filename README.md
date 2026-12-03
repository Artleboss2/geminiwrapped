# Gemini Wrapped

Une rétrospective annuelle de ton activité Gemini, générée à partir de ton export **Google Takeout**.
Dépose le `.zip`, obtiens ton wrapped. Le fichier n'est jamais envoyé nulle part : tout est lu et calculé
dans l'onglet du navigateur.

## Utilisation

1. Demande ton export sur [takeout.google.com](https://takeout.google.com) en cochant **Mon activité › applications Gemini** (format HTML).
2. Télécharge l'archive, sans même la décompresser.
3. Ouvre le site, dépose le `.zip` dans la zone prévue.

L'outil cherche `Takeout / Mon activité / applications Gemini / MonActivité.html` dans l'archive.
Le fichier `.html` seul est aussi accepté, et plusieurs `.zip` peuvent être déposés en même temps
(utile quand Google découpe un gros Takeout en plusieurs parties).

## Ce que calcule le wrapped

- volume : prompts, mots écrits, mots générés, équivalent papier ;
- rythme : heures, jours de la semaine, jours actifs, plus longue série, journée record ;
- discussions : nombre de fils, top 5 des plus longs, fichiers joints, canvas, annotations ;
- vocabulaire : mots les plus fréquents, mot signature ;
- records : prompt le plus long, réponse la plus longue ;
- calendrier : prompts par mois et carte de chaleur de chaque jour ;
- portrait : un profil déduit de tes habitudes (rythme, pièces jointes, longueur des prompts…).

## Confidentialité

- aucun `fetch`, aucun `XMLHttpRequest`, aucune police ou script distant : la page fonctionne hors ligne ;
- aucun cookie, aucun stockage local, aucune analytique ;
- les fichiers restent en mémoire le temps du calcul, puis sont oubliés au rechargement ;
- la page est marquée `noindex, nofollow` pour ne pas finir dans un moteur de recherche.

Pour vérifier : ouvre les outils de développement, onglet Réseau, dépose un export — seules les
requêtes servant les fichiers du site apparaissent.

## Structure

```
index.html            page unique (accueil + 9 chapitres)
assets/css/style.css  styles, aucune dépendance
assets/js/zip.js      lecteur ZIP minimaliste (DecompressionStream, pas de librairie)
assets/js/analytics.js  lecture de MonActivité.html + statistiques
assets/js/app.js      interface, graphiques, navigation
assets/fonts/         Clash Display + Switzer (Fontshare), auto-hébergées
```

C'est un site purement statique : trois scripts classiques, pas de build, pas de `npm install`.
Ouvre `index.html` directement ou sert le dossier avec n'importe quel serveur statique :

```sh
python -m http.server 8080
```

Pour publier : GitHub Pages sur la branche `main` (Settings › Pages › Deploy from a branch), ou
n'importe quel hébergement de fichiers statiques.

## Format pris en charge

Le parseur lit les entrées `.outer-cell` de l'export d'activité Google (français et anglais), tolère
les pièces jointes, les canvas et les commentaires, et ignore les autres fichiers HTML du Takeout.
