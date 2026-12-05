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
  - type: test
    path: test/unit/relationshipChart.test.js
---

# Déplier et replier les branches de la famille proche

## Critère

- Dans le graphe de relations en famille proche, une commande sur la carte
  affiche les parents ou les enfants consultables jusqu’alors hors du graphe,
  une génération à la fois. Elle fonctionne à la souris, au clavier et au
  toucher.
- Maj + clic sur le chevron déplie tous les ascendants ou descendants
  consultables de la carte dans cette direction, y compris si la branche est
  déjà ouverte sur une génération. La commande « Déplier toute une branche »,
  suivie du choix d’un chevron, donne accès au même résultat au clavier et au
  toucher, même si la première génération est déjà visible.
- Tant que Maj est maintenue, les chevrons déjà à l’écran qui permettent un
  dépliage complet deviennent doubles et pointent dans le sens du dépliage.
  Leur icône habituelle revient au relâchement ou à la perte de focus de la
  fenêtre.
- Replier une branche retire les cartes qui dépendent de son dépliage. Les
  cartes accessibles par une autre branche ouverte restent affichées.
- Le dépliage et le repliage laissent la carte utilisée au même endroit à
  l’écran, au même niveau de zoom. La personne centrale et la fiche ouverte
  sont conservées.
- Un proche masqué par les permissions ne produit ni carte ni commande de
  dépliage à lui seul.

## Vérification

Déplacer et zoomer le graphe, ouvrir une fiche, puis déplier et replier les
branches d’une autre carte. Déplier une génération, puis utiliser Maj + clic
sur le même chevron pour afficher la lignée complète. Vérifier aussi la
commande « Déplier toute une branche » avec des descendants de plusieurs
unions, des proches communs à deux familles et un compte qui ne peut pas
consulter les fiches privées.
