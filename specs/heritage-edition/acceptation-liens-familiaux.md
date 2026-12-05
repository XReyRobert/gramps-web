---
id: HERITAGE-AC-003
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Enregistrer un lien dans la bonne famille
relations:
  verifies:
    - HERITAGE-REQ-003
artifacts:
  - type: test
    path: test/unit/heritageEditing.test.js
---

# Enregistrer un lien dans la bonne famille

## Critère

- Depuis le panneau de la personne sélectionnée, un compte autorisé peut
  rattacher un parent, un enfant et un conjoint lors de trois essais séparés.
  Chaque lien est visible dans l’arbre et depuis les fiches concernées
  après enregistrement et rechargement.
- Les commandes d’ajout sont visibles dans la section des liens de la
  fiche. Le formulaire identifie la famille cible ou indique qu’il crée
  une nouvelle famille avant la validation.
- Sur une personne ayant plusieurs familles, le compte peut choisir une
  famille puis, dans deux essais séparés, corriger une personne liée et
  modifier un type de lien compatible avec Gramps. Les autres liens sont
  préservés dans les deux cas.
- Si l’API refuse l’opération, le panneau affiche l’erreur et l’arbre
  reflète l’état confirmé par le serveur. Une nouvelle tentative valide
  produit un seul lien. Un compte en lecture seule accède aux liens
  consultables sans commandes de modification.

## Vérification

Utiliser un arbre de démonstration avec deux unions et plusieurs types de
filiation. Contrôler les deux extrémités du lien et les données de la famille
ciblée après chaque opération.

## Signal d’échec

Une autre famille est modifiée, le lien manque sur une des fiches, apparaît en
double ou diffère entre l’état affiché et l’état rechargé.
