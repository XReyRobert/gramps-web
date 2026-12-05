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
---

# Explorer l’arbre interactif

## Exigence

La vue Arbre doit représenter les personnes et leurs liens de parenté et
d’union autour d’une personne centrale. L’utilisateur doit pouvoir déplacer
la vue, zoomer, rechercher une personne par son nom, afficher sa fiche en la
sélectionnant et recentrer l’arbre sur elle.

L’arbre et sa recherche doivent respecter les permissions de consultation et
les règles de confidentialité de Gramps Web.

## Raison

La représentation des liens donne un contexte à la fiche et permet de suivre
une branche sans quitter l’arbre.

## Acceptation

- [HERITAGE-AC-001](acceptation-arbre.md)

## Vérification

Parcourir un arbre de démonstration contenant plusieurs générations et
vérifier le parcours avec deux comptes ayant des droits de consultation
différents.
