---
id: HERITAGE-AC-006
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Revenir à la vue précédente du graphe de relations
relations:
  verifies:
    - HERITAGE-REQ-001
artifacts:
  - type: test
    path: test/unit/treeChartDefinitions.test.js
  - type: test
    path: test/unit/chartViewport.test.js
---

# Revenir à la vue précédente du graphe de relations

## Critère

- Après un changement de personne centrale, le bouton Retour du graphe de
  relations rétablit la personne centrale précédente, le mode Famille proche
  ou Famille élargie, le cadrage et le niveau de zoom.
- Les branches précédemment dépliées sont rouvertes, à la génération près
  ou entièrement, pour les personnes encore consultables. La fiche de la
  personne précédemment affichée est rouverte,
  ou le panneau est fermé si aucune fiche n’était affichée.
- Si la taille du graphe a changé, le même point de l’arbre reste au centre
  de la zone disponible.

## Vérification

Dans le graphe de relations, déplier deux générations, zoomer et déplacer
l’arbre. Ouvrir la fiche d’un ancêtre et utiliser « Centrer l’arbre sur cette
personne ». Changer le zoom et ouvrir une autre fiche. Appuyer une fois sur
Retour et comparer les branches, le cadrage et la fiche à la vue de départ.
