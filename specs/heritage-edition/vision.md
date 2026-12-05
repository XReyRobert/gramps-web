---
id: HERITAGE-VISION-001
type: Vision
namespace: gramps-web.heritage-edition
status: accepted
title: Gramps Web Heritage Edition
---

# Gramps Web Heritage Edition

Heritage Edition permet d’explorer et de tenir à jour une généalogie dans
Gramps Web. L’utilisateur peut retrouver une personne, comprendre sa place
dans la famille et corriger sa fiche ou ses liens depuis l’arbre.

La vue Famille de MyHeritage sert de référence pour les interactions autour
d’une personne. Heritage Edition adopte sa propre identité visuelle et
s’appuie sur le frontend, l’API, le modèle de données et les permissions de
Gramps Web.

## Périmètre de la V1

- [Explorer l’arbre interactif](arbre.md). Rechercher et sélectionner une
  personne, se déplacer, zoomer et recentrer l’arbre.
- [Consulter et éditer une fiche](fiche.md). Ouvrir la personne sélectionnée
  dans un panneau à droite et retrouver son contexte dans l’arbre après
  l’enregistrement.
- [Ajouter et modifier les liens familiaux](liens-familiaux.md). Gérer des
  liens de parenté et d’union depuis ce même panneau.
- [Donner à la vue son identité visuelle](navigation.md). Sur ordinateur,
  le menu Gramps Web reste le point d’entrée à gauche, l’arbre occupe le
  centre et la fiche s’ouvre à droite. La V1 réutilise la navigation,
  les routes et l’accueil de Gramps Web.

## Références

- [Vue Famille de MyHeritage](https://education.myheritage.fr/article/making-the-most-of-different-tree-views-on-myheritage/)
- [Guide de développement Gramps Web](https://www.grampsweb.org/development/dev/)
- [Architecture du frontend Gramps Web](https://www.grampsweb.org/development/frontend/architecture/)
