---
id: HERITAGE-REQ-001
type: Requirement
namespace: gramps-web.heritage-edition
status: accepted
title: Explorer l’arbre interactif
relations:
  refines:
    - HERITAGE-VISION-001
artifacts:
  - type: file
    path: src/views/GrampsjsViewTree.js
  - type: file
    path: src/charts/model/FamilyGraph.js
  - type: file
    path: src/charts/ChartCanvas.js
  - type: file
    path: src/components/GrampsjsRelationshipChart.js
---

# Explorer l’arbre interactif

## Exigence

La vue Arbre doit représenter les personnes et leurs liens de parenté et
d’union autour d’une personne centrale. L’utilisateur doit pouvoir déplacer
la vue, zoomer, rechercher une personne par son nom, afficher sa fiche en la
sélectionnant et recentrer l’arbre sur elle.

Le graphe de relations s’ouvre sur la famille proche de la personne centrale.
La famille élargie reste accessible et utilise le degré de séparation
configuré. L’arbre distingue la personne centrale de celle dont la fiche est
ouverte. La recherche montre les identifiants Gramps et les dates disponibles.
Les cartes de personnes homonymes affichent aussi leur identifiant.

En famille proche, les cartes permettent de déplier puis de replier les
parents ou les enfants consultables d’une personne, une génération à la fois.
Maj + clic ou la commande « Déplier toute une branche » affiche toutes les
générations d’ascendants ou de descendants dans la direction choisie.

Le bouton Retour du graphe de relations restaure la vue quittée lors d’un
changement de personne centrale, avec son cadrage, ses branches et sa fiche.

L’arbre et sa recherche doivent respecter les permissions de consultation et
les règles de confidentialité de Gramps Web.

## Raison

La représentation des liens donne un contexte à la fiche et permet de suivre
une branche sans quitter l’arbre.

## Acceptation

- [HERITAGE-AC-001](acceptation-arbre.md)
- [HERITAGE-AC-005](acceptation-branches.md)
- [HERITAGE-AC-006](acceptation-retour-arbre.md)

## Vérification

Parcourir un arbre de démonstration contenant plusieurs générations et
vérifier le parcours avec deux comptes ayant des droits de consultation
différents.
