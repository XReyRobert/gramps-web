---
id: HERITAGE-AC-001
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Naviguer dans l’arbre et retrouver une personne
relations:
  verifies:
    - HERITAGE-REQ-001
artifacts:
  - type: test
    path: test/unit/treeChartDefinitions.test.js
  - type: test
    path: test/unit/chartViewport.test.js
  - type: test
    path: test/unit/familyGraph.test.js
  - type: test
    path: test/unit/personCard.test.js
---

# Naviguer dans l’arbre et retrouver une personne

## Critère

- Dans un arbre de plusieurs générations, des liens visibles permettent de
  distinguer l’ascendance, la descendance et les unions de la personne
  centrale.
- L’utilisateur peut déplacer et zoomer la vue, trouver une personne
  consultable par son nom, ouvrir sa fiche, puis recentrer l’arbre sur elle.
- Le graphe de relations affiche d’abord les parents, frères et sœurs des
  mêmes familles parentales, partenaires et enfants disponibles. Basculer
  en famille élargie rétablit le périmètre défini dans les préférences.
- Ouvrir la fiche d’un proche conserve le centre de l’arbre et distingue
  les deux personnes. Deux fiches de même nom se distinguent par leurs
  identifiants et, lorsqu’elles sont connues, leurs dates.
- Avec un compte sans autorisation de consulter une fiche privée, ni l’arbre
  ni sa recherche ne révèlent les informations privées de cette personne.

## Vérification

Reproduire le parcours avec des données de démonstration comprenant une
famille sur trois générations et une fiche privée.

## Signal d’échec

La recherche ou la sélection aboutit à une mauvaise personne, le
recentrage ne correspond pas à la personne choisie, ou une information
privée est affichée au compte qui n’y a pas droit.
