# Gemini Wrapped

Une rétrospective annuelle de ton activité Gemini, présentée comme un **story** : 16 cartes plein écran,
avance automatique, tap ou glissement pour naviguer. Dépose ton export **Google Takeout**, obtiens ton
wrapped. Le fichier n'est jamais envoyé nulle part : tout est lu et calculé dans l'onglet du navigateur.

## Utilisation

1. Demande ton export sur [takeout.google.com](https://takeout.google.com) en cochant **Mon activité › applications Gemini** (format HTML).
2. Télécharge l'archive, sans même la décompresser.
3. Ouvre le site, dépose le `.zip` dans la zone prévue : le story démarre.

Ensuite : tap à droite ou flèche → pour avancer, tap à gauche pour revenir, appui maintenu ou bouton pause
pour arrêter le défilement automatique, glissement horizontal pour naviguer.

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
- portrait : un profil déduit de tes habitudes (rythme, pièces jointes, longueur des prompts…) ;
- facture : tokens estimés (prompts et réponses) et coût théorique chez plusieurs modèles Gemini.

## Tokens et coût estimé

Le compteur estime les tokens à partir du texte : ~4,3 caractères par token, avec un plancher de
1,35 token par mot. C'est une estimation, pas un tokenizer exact — compter précisément demanderait
le vocabulaire du modèle (plusieurs Mo) et donc un fichier téléchargé, ce qui casserait la promesse
« aucun réseau ». L'écart attendu est de quelques pour cent, et il est annoncé dans la carte.

Le coût est calculé avec les tarifs publics de l'API Gemini (USD par million de tokens, décembre 2026) :

| Modèle | Entrée | Sortie |
| --- | --- | --- |
| **Gemini 4 Hydrogen** | 1,50 $ | 7,50 $ |
| Gemini 3.8 Flash | 0,75 $ | 3,75 $ |
| Gemini 4 Neon | 3,00 $ | 15,00 $ |
| Gemini 4 Carbon | 4,00 $ | 20,00 $ |

Les tarifs vivent dans `assets/js/analytics.js` (constante `PRICES`) — une ligne à changer quand Google
met ses prix à jour. Les tokens de réflexion (*thinking*) et le cache ne figurent pas dans l'export :
le chiffre réel serait plus élevé sur un modèle à raisonnement.

## Langues

Interface **français / anglais**. La langue est devinée à partir des dates de ton export (Takeout traduit
les noms de mois), et le sélecteur FR/EN change tout instantanément — y compris au milieu du story, sans
perdre la carte en cours. Aucun choix n'est enregistré dans le navigateur.

## Confidentialité

- aucun `fetch`, aucun `XMLHttpRequest`, aucune police ou script distant : la page fonctionne hors ligne ;
- aucun cookie, aucun stockage local, aucune analytique — pas même la langue choisie ;
- les fichiers restent en mémoire le temps du calcul, puis sont oubliés au rechargement ;
- la page est marquée `noindex, nofollow` pour ne pas finir dans un moteur de recherche.

Pour vérifier : ouvre les outils de développement, onglet Réseau, dépose un export — seules les
requêtes servant les fichiers du site apparaissent.

## Structure

```
index.html              page unique : accueil + lecteur de story
assets/css/style.css    styles, aucune dépendance
assets/js/zip.js        lecteur ZIP minimaliste (DecompressionStream, pas de librairie)
assets/js/analytics.js  lecture de MonActivité.html + statistiques
assets/js/i18n.js       chaînes FR/EN, dates et nombres localisés
assets/js/story.js      les 15 cartes du story, dans les deux langues
assets/js/app.js        lecteur (progression, gestes, pause), rendu, copie du résumé
assets/fonts/           Clash Display + Switzer (Fontshare), auto-hébergées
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
