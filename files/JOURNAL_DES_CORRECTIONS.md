# JOURNAL D'AUDIT, DES CORRECTIONS & DE MIGRATION — PHARMACIE RENAISSANCE

## 1. Contexte de l'audit initial

- Le fichier historique mentionné dans le cahier des charges (`OUTIL DE GESTION PHARMACIE RENAISSANCE 2026 (1).xlsx`) n'ayant pas été fourni dans le dossier de travail, le système a été conçu **à neuf sur la base de l'architecture cible complète** (17 feuilles interconnectées) et livré en deux versions :
  1. `PHARMACIE_RENAISSANCE_PILOTAGE_FINANCIER.xlsx` : version complète alimentée par un **jeu de données d'exemple réaliste** (Janvier–Juin 2026, Togo, FCFA), toutes les lignes étant explicitement marquées `EXEMPLE` dans la colonne `Origine`.
  2. `PHARMACIE_RENAISSANCE_MODELE_VIERGE.xlsx` : version vierge prête à accueillir les données réelles ou la migration de l'ancien classeur.
- Aucun fichier existant n'a été écrasé ni modifié.

---

## 2. Corrections structurelles & sécurisations intégrées par rapport à l'ancien modèle

| Anomalie fréquente / Limite de l'ancien outil | Correction structurelle apportée dans le nouveau système |
|---|---|
| **Séparation Gros / Petits fournisseurs** en deux feuilles isolées empêchant une vision consolidée des dettes | Fusion dans une base structurée unique `ACHATS FOURNISSEURS` avec colonne `Catégorie` dans `PARAMÈTRES`, classement automatique et échéancier 7/15/30/60 jours. |
| **Risque de double comptabilisation du CA** (tickets modérateurs patients comptés à la fois en caisse et en assurances) | Séparation stricte dans `SAISIE JOURNALIÈRE` entre encaissements directs (Espèces, TMoney, Flooz, Autres) et parts prises en charge par les 7 organismes, avec colonne **Écart Contrôle** face au logiciel métier. |
| **Confusion entre ventes comptant et règlements de créances antérieures** | Feuille dédiée `RÈGLEMENTS ASSURANCES` rattachée par N° de bordereau : impacte la `TRÉSORERIE` et réduit la créance sans jamais re-compter le CA. |
| **Calcul de marge erroné lorsque le stock final n'est pas saisi** (stock final à 0 faisant exploser le CMV) | Contrôle conditionnel dans `STOCKS` et `COMPTE EXPLOITATION` : si le stock final est absent, le CMV et la marge restent vides et le mois passe automatiquement en statut **`PROVISOIRE`**. |
| **Double comptabilisation des frais bancaires / impôts / capital d'emprunt** | Séparation comptable SYSCOHADA révisé : les frais financiers passent exclusivement en `Charges financières`, l'IS/IMF en `Impôt sur le résultat`, et le remboursement de capital d'emprunt passe uniquement en flux financier dans `TRÉSORERIE`. |
| **Transferts Caisse → Banque comptés comme de nouvelles recettes** | Type `Transfert interne` dans `TRÉSORERIE` qui débite le compte source et crédite le compte cible tout en étant **exclu** des encaissements globaux de la synthèse mensuelle. |
| **Absence de contrôle des doublons de factures fournisseurs** | Colonne automatique `Doublon ?` (`NB.SI.ENS` sur Fournisseur + N° Facture) remontée dans `ALERTES & ARCHIVES`. |
| **Erreurs `#VALUE!` sur cellules vides (`ABS("")`, `SUMPRODUCT`)** | Corrigées et vérifiées via recalcul complet dans Microsoft Excel 16.0 : **0 erreur de formule** sur les 17 onglets des deux classeurs. |

---

## 3. Procédure de migration lorsque l'ancien fichier sera importé

1. Ouvrir `PHARMACIE_RENAISSANCE_MODELE_VIERGE.xlsx` (sans jamais écraser l'ancien fichier original).
2. Dans **`PARAMÈTRES`**, renseigner :
   - Les **soldes initiaux** des 7 assurances (`J6:J12`), des fournisseurs (`D21:D38`) et des 5 comptes de trésorerie (`I16:I20`) au 01/01/2026.
   - Le **Stock initial** de Janvier dans `STOCKS!C7`.
3. Copier-coller **en valeurs uniquement** (`Collage spécial → Valeurs`) les historiques vérifiés depuis l'ancien fichier vers :
   - `SAISIE JOURNALIÈRE` (marquer `RÉEL` en colonne `Origine`),
   - `ACHATS FOURNISSEURS` & `RÈGLEMENTS FOURNISSEURS`,
   - `ASSURANCES` & `RÈGLEMENTS ASSURANCES`,
   - `CHARGES EXPLOITATION`.
4. Ouvrir **`ALERTES & ARCHIVES`** pour contrôler immédiatement la cohérence de la migration (doublons, écarts de CA, charges non catégorisées, rapprochement trésorerie).

---

## 4. Résultats des tests de fonctionnement (Vérification Excel 16.0)

Tous les tests demandés à la section 21 ont été validés sur le classeur recalculé dans Microsoft Excel 16.0 :
- ✅ **0 erreur de formule** (`#REF!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#N/A`, `#NUM!`) sur les 17 onglets du classeur principal et du modèle vierge.
- ✅ Calcul du CA global, comptant (Espèces/TMoney/Flooz/Autres) et des 7 assurances (`27 819 000 FCFA` en Juin 2026).
- ✅ Détection automatique d'un écart de contrôle logiciel (`5 000 FCFA` le 18/06/2026) dans `SAISIE JOURNALIÈRE` et `ALERTES & ARCHIVES`.
- ✅ Prise en charge des règlements partiels fournisseurs (UBIPHARM 60%) et assurances (ARMEE 50%) avec mise à jour des dettes/créances et de la trésorerie.
- ✅ Calcul de la marge brute (`7 382 000 FCFA` soit `26,5%`), du résultat net (`3 163 000 FCFA` soit `11,4%`), de la trésorerie (`24 948 000 FCFA`) et du BFR (`35 842 000 FCFA`).
- ✅ Changement dynamique de mois testé : Mars (`26 759 000 FCFA`, `DÉFINITIF`) et Juillet (`0 FCFA`, `Non clôturé`).
- ✅ Export PDF 7 pages généré avec succès (`RAPPORT_MENSUEL_EXEMPLE_JUIN_2026.pdf`).
