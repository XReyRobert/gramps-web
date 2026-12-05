---
id: HERITAGE-REQ-004
type: Requirement
namespace: gramps-web.heritage-edition
status: accepted
title: Habiller l’espace Arbre en réutilisant la navigation Gramps Web
relations:
  refines:
    - HERITAGE-VISION-001
artifacts:
  - type: file
    path: src/GrampsJs.js
---

# Habiller l’espace Arbre en réutilisant la navigation Gramps Web

## Exigence

La V1 doit donner à l’espace Arbre une identité visuelle propre à Heritage
Edition et réutiliser le menu, les routes et les destinations existantes de
Gramps Web. Sur ordinateur, le menu occupe le côté gauche, l’arbre la zone
centrale et la fiche de la personne sélectionnée le panneau de droite.

## Raison

Le menu conserve les repères habituels. Le panneau droit permet de travailler
sur une fiche avec l’arbre toujours visible.

## Acceptation

- [HERITAGE-AC-004](acceptation-navigation.md)

## Vérification

Ouvrir la route Arbre depuis le menu existant, sélectionner une personne et
vérifier la disposition. Utiliser ensuite le même menu pour ouvrir une autre
rubrique de Gramps Web.
