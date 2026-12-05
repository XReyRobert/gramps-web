---
id: HERITAGE-REQ-003
type: Requirement
namespace: gramps-web.heritage-edition
status: accepted
title: Ajouter et modifier les liens familiaux depuis l’arbre
relations:
  refines:
    - HERITAGE-VISION-001
  depends_on:
    - HERITAGE-REQ-002
artifacts:
  - type: file
    path: src/components/GrampsjsTreeChartAddPerson.js
  - type: file
    path: src/components/GrampsjsFamily.js
  - type: file
    path: src/components/GrampsjsRelationships.js
  - type: file
    path: src/util/familyLinks.js
---

# Ajouter et modifier les liens familiaux depuis l’arbre

## Exigence

Un utilisateur habilité doit pouvoir rattacher un parent, un enfant ou
un conjoint depuis le panneau de la personne sélectionnée. Il doit pouvoir
corriger la personne associée à un lien existant et modifier le type de
relation lorsque Gramps le permet, par exemple pour une filiation
adoptive.

L’opération doit viser la famille concernée et préserver les autres liens.
Si plusieurs familles sont possibles, le panneau doit permettre de choisir
celle à modifier. Les opérations utilisent les objets Famille et les
permissions applicables de l’API Gramps Web.

Les actions d’ajout sont accessibles à côté des liens dans la fiche.
Les formulaires indiquent la famille cible par son identifiant ou signalent
la création d’une nouvelle famille.

Après un enregistrement confirmé, l’arbre et les fiches concernées doivent
représenter le même lien. Le panneau doit indiquer un refus ou un échec
d’enregistrement et permettre une nouvelle tentative à partir de l’état
confirmé par le serveur.

## Raison

Une correction de parenté peut toucher plusieurs personnes. Le choix de la
famille évite d’appliquer la correction à une autre union ou filiation.

## Acceptation

- [HERITAGE-AC-003](acceptation-liens-familiaux.md)

## Vérification

Vérifier l’ajout et la correction des liens sur un arbre dont une personne
appartient à plusieurs familles. Comparer les liens visibles depuis chaque
fiche concernée et après rechargement.
