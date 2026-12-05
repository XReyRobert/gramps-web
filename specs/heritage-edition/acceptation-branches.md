---
id: HERITAGE-AC-005
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Déplier et replier les branches de la famille proche
relations:
  verifies:
    - HERITAGE-REQ-001
artifacts:
  - type: test
    path: test/unit/familyGraph.test.js
  - type: test
    path: test/unit/chartViewport.test.js
---

# Déplier et replier les branches de la famille proche

## Critère

- Dans le graphe de relations en famille proche, une commande sur la carte
  affiche les parents ou les enfants consultables jusqu’alors hors du graphe,
  une génération à la fois. Elle fonctionne à la souris, au clavier et au
  toucher.
- Replier une branche retire les cartes qui dépendent de son dépliage. Les
  cartes accessibles par une autre branche ouverte restent affichées.
- Le dépliage et le repliage laissent la carte utilisée au même endroit à
  l’écran, au même niveau de zoom. La personne centrale et la fiche ouverte
  sont conservées.
- Un proche masqué par les permissions ne produit ni carte ni commande de
  dépliage à lui seul.

## Vérification

Déplacer et zoomer le graphe, ouvrir une fiche, puis déplier et replier les
branches d’une autre carte. Répéter avec des proches communs à deux familles
et avec un compte qui ne peut pas consulter les fiches privées.
