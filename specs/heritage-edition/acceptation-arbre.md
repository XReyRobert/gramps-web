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
---

# Naviguer dans l’arbre et retrouver une personne

## Critère

- Dans un arbre de plusieurs générations, des liens visibles permettent de
  distinguer l’ascendance, la descendance et les unions de la personne
  centrale.
- L’utilisateur peut déplacer et zoomer la vue, trouver une personne
  consultable par son nom, ouvrir sa fiche, puis recentrer l’arbre sur elle.
- Avec un compte sans autorisation de consulter une fiche privée, ni l’arbre
  ni sa recherche ne révèlent les informations privées de cette personne.

## Vérification

Reproduire le parcours avec des données de démonstration comprenant une
famille sur trois générations et une fiche privée.

## Signal d’échec

La recherche ou la sélection aboutit à une mauvaise personne, le
recentrage ne correspond pas à la personne choisie, ou une information
privée est affichée au compte qui n’y a pas droit.
