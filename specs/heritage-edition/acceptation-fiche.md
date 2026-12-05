---
id: HERITAGE-AC-002
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Modifier une fiche en gardant son contexte dans l’arbre
relations:
  verifies:
    - HERITAGE-REQ-002
artifacts:
  - type: test
    path: test/unit/heritageEditing.test.js
  - type: test
    path: test/unit/treeChartDefinitions.test.js
---

# Modifier une fiche en gardant son contexte dans l’arbre

## Critère

- Après déplacement et zoom de l’arbre, un compte autorisé sélectionne une
  personne, modifie son nom dans le panneau droit et enregistre. Le panneau
  et la carte affichent le nouveau nom, la sélection, la position et le zoom
  sont conservés, et le nouveau nom est toujours présent après rechargement.
- Annuler une modification laisse les données enregistrées en place. Si
  l’API refuse l’enregistrement, le panneau signale l’erreur et permet
  de corriger la saisie.
- Un compte en lecture seule peut consulter les informations autorisées
  et accède à une fiche sans commandes de modification.
- Après sélection d’une personne, une fiche longue défile dans son panneau
  à la molette et au clavier. L’identité reste visible pendant le défilement.
  Un raccourci amène la section correspondante en vue et y place le focus
  clavier.
- Sur téléphone, la fiche s’ouvre en plein écran. À la fermeture,
  le focus revient à la commande d’ouverture et l’arbre retrouve
  son centrage et son zoom.

## Vérification

Exécuter les parcours d’enregistrement, d’annulation et de refus de l’API
sur une fiche de démonstration, puis ouvrir cette fiche en lecture seule.
Sélectionner une personne dont la fiche dépasse la hauteur du panneau et
atteindre les dernières sections à la molette et avec les touches de navigation.

## Signal d’échec

Une saisie annulée est persistée, une erreur est présentée comme une
réussite, ou la fiche et l’arbre divergent après enregistrement.
