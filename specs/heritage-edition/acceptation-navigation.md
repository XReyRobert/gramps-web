---
id: HERITAGE-AC-004
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Accéder à la vue Arbre depuis le menu Gramps Web
relations:
  verifies:
    - HERITAGE-REQ-004
artifacts:
  - type: test
    path: test/unit/treeDefaults.test.js
---

# Accéder à la vue Arbre depuis le menu Gramps Web

## Critère

Sur ordinateur, l’entrée Arbre du menu de gauche ouvre la route Arbre. La
sélection d’une personne maintient le menu à gauche et l’arbre au centre,
et fait apparaître la fiche à droite. Le menu utilise les couleurs et les
styles Heritage Edition et permet de rejoindre les rubriques existantes,
comme Personnes et Familles.

## Vérification

Comparer la disposition à la maquette Heritage Edition lorsqu’elle sera
disponible et utiliser les entrées Arbre, Personnes et Familles avec un
compte de consultation.

## Signal d’échec

L’ouverture de la fiche occupe la place du menu ou remplace l’arbre, ou un
élément du menu mène à une autre destination que celle prévue par Gramps Web.
