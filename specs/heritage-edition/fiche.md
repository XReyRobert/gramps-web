---
id: HERITAGE-REQ-002
type: Requirement
namespace: gramps-web.heritage-edition
status: accepted
title: Consulter et éditer une fiche depuis l’arbre
relations:
  refines:
    - HERITAGE-VISION-001
artifacts:
  - type: file
    path: src/views/GrampsjsViewPerson.js
  - type: file
    path: src/components/GrampsjsPerson.js
  - type: file
    path: src/views/GrampsjsViewTree.js
---

# Consulter et éditer une fiche depuis l’arbre

## Exigence

La sélection d’une personne dans l’arbre doit ouvrir sa fiche dans le panneau
de droite sur ordinateur. Un utilisateur autorisé doit pouvoir y modifier les
informations de la fiche en s’appuyant sur le modèle de données et les règles
de validation de Gramps Web.

L’identité, l’identifiant Gramps, les dates disponibles, le portrait et le
bouton d’édition restent accessibles pendant le défilement. Des raccourcis
conduisent aux sections disponibles, notamment les liens, les événements,
les sources, les notes et les médias. Sur une largeur réduite, la fiche
s’ouvre en plein écran et sa fermeture rend le focus à l’arbre.

Après un enregistrement confirmé, la fiche et la carte de la personne doivent
afficher les données actualisées. La vue doit conserver la personne sélectionnée,
la position et le niveau de zoom. Le panneau doit proposer l’annulation de la
saisie et signaler un refus d’enregistrement en laissant la saisie
corrigeable.

## Raison

La consultation de l’arbre donne le contexte nécessaire pour identifier la
bonne personne et vérifier les corrections apportées à sa fiche.

## Acceptation

- [HERITAGE-AC-002](acceptation-fiche.md)

## Vérification

Modifier le nom d’une personne depuis l’arbre et comparer le panneau, la
carte et la fiche rechargée. Vérifier également l’annulation, le refus
d’enregistrement et le parcours avec un compte en lecture seule.
