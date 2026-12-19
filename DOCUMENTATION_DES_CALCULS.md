# DOCUMENTATION DES CALCULS & FORMULES FINANCIÈRES — PHARMACIE RENAISSANCE

Référentiel comptable : **SYSCOHADA Révisé (Togo)** — Devise : **Franc CFA (FCFA)**.

---

## 1. Chiffre d'affaires & Encaissements (`SAISIE JOURNALIÈRE`)

- **Total Comptant (col. I)** : `= Espèces + TMoney + Flooz + Autres encaissements directs`
- **Total Assurances (col. Q)** : `= INAM + AMU + SUNU + GRAS SAVOYE + ARMEE + AED + CDE`
  - *Règle anti-double comptabilisation* : les colonnes assurances contiennent uniquement la part prise en charge par les organismes (tiers payant). Les tickets modérateurs payés par les patients figurent uniquement dans le comptant.
- **CA Total TTC (col. R)** : `= Total Comptant + Total Assurances`
- **CA Net HT (col. S)** : `= CA Total TTC / (1 + Taux_TVA_Moyen)` (paramétré à `0%` par défaut pour les médicaments exonérés au Togo dans `PARAMÈTRES!B13`, modifiable selon la part parapharmacie).
- **Écart de contrôle logiciel (col. U)** : `= CA Total TTC - CA Logiciel Métier` (doit être égal à `0`).

---

## 2. Achats & Dettes Fournisseurs (`ACHATS FOURNISSEURS` & `RÈGLEMENTS FOURNISSEURS`)

- **Montant TTC (col. I)** : `= Montant HT + TVA`
- **Montant Net à Payer (col. L)** : `= Montant TTC - Remises + Frais accessoires`
- **Montant Payé (col. N)** : `= SOMME.SI.ENS(RÈGLEMENTS FOURNISSEURS!Montant_Payé ; N°_Facture ; Facture_Ligne)` (supporte les paiements partiels multiples).
- **Solde Restant Dû (col. O)** : `= MAX(0 ; Montant Net - Montant Payé)`
- **Contrôle anti-doublon (col. R)** : `= SI(NB.SI.ENS(Fournisseurs ; Fournisseur ; N°Factures ; N°Facture) > 1 ; "DOUBLON" ; "OK")`
- **Prévision des paiements à 7 / 15 / 30 / 60 jours** : agrégation par `SOMME.SI.ENS` sur les factures à solde positif comparées à `Date_Référence + 7 / 15 / 30 / 60`.

---

## 3. Créances Assurances (`ASSURANCES` & `RÈGLEMENTS ASSURANCES`)

- **Échéance bordereau (col. J)** : `= Date facturation + Délai_Organisme` (délai paramétré par organisme dans `PARAMÈTRES!I6:I12`).
- **Montant Réglé (col. K)** : `= SOMME.SI(RÈGLEMENTS ASSURANCES!Réf_Bordereau ; N°_Bordereau ; Montant_Reçu)`.
- **Solde Restant à Recouvrer (col. N)** : `= MAX(0 ; Montant Facturé - Montant Réglé - Rejets/Retenues + Ajustements validés)`.
- **Ancienneté (col. P)** : tranches `0-30j`, `31-60j`, `61-90j`, `>90j` calculées par rapport à la date de référence (`PARAMÈTRES!B12`).

---

## 4. Stocks, CMV & Marge Commerciale (`STOCKS`)

- **Coût des Marchandises Vendues — CMV Retenu (col. J)** :
  - Si un **CMV Direct Logiciel** est saisi (col. I) → utilisé prioritairement.
  - Sinon, si Stock Initial (col. C) **et** Stock Final (col. F) sont renseignés :
    $$\text{CMV} = \text{Stock Initial} + \text{Achats Nets} + \text{Frais Incorporables} - \text{Stock Final} + \text{Ajustements d'inventaire}$$
  - Sinon → laissé **vide** (`""`) et le mois passe automatiquement en statut **`PROVISOIRE`** (jamais remplacé par zéro).
- **Variation de stock (col. K)** : `= Stock Final - Stock Initial`
- **Marge Brute (col. M)** : `= CA Net - CMV Retenu`
- **Taux de Marge Brute (col. N)** : `= Marge Brute / CA Net`

---

## 5. Compte d'Exploitation (`COMPTE EXPLOITATION` — SYSCOHADA Révisé)

- **Marge Commerciale Brute** = `CA Net - CMV`
- **Total Charges d'Exploitation (hors dotations)** = `Charges de personnel + Charges immobilières + Charges courantes + Obligations fiscales d'exploitation`
- **Excédent Brut d'Exploitation (EBE)** = `Marge Brute + Autres produits d'exploitation - Total Charges d'exploitation`
- **Résultat d'Exploitation** = `EBE - Dotations aux amortissements`
- **Résultat Avant Impôt (RCAI)** = `Résultat d'Exploitation - Charges financières`
  - *Anti-double comptabilisation* : les intérêts d'emprunts et frais bancaires sont isolés en `Charges financières` et exclus des `Charges courantes`.
  - *Remboursement capital d'emprunt* : exclu du compte de résultat (traité uniquement en décaissement dans `TRÉSORERIE`).
- **Résultat Net** = `RCAI - Impôt sur le résultat (IS / IMF)`
- **Rentabilité Nette (%)** = `Résultat Net / CA Net`

---

## 6. Trésorerie (`TRÉSORERIE`)

Pour chacun des 5 comptes (`Caisse Espèces`, `Compte TMoney`, `Compte Flooz`, `Banque Principale`, `Autres Disponibilités`) :
$$\text{Solde Théorique} = \text{Solde Initial} + \text{Total Entrées} - \text{Total Sorties}$$

- **Neutralisation des transferts internes** : un versement d'espèces en banque (`Type = "Transfert interne"`) sort de `Caisse Espèces` et entre en `Banque Principale`, mais est **exclu** des colonnes d'encaissements/décaissements globaux de la synthèse mensuelle afin de ne jamais gonfler artificiellement les recettes.
- **Écart de rapprochement** : `= Solde Réel Constaté - Solde Théorique`.

---

## 7. Ratios d'Analyse Financière (`ANALYSE FINANCIÈRE`)

| Indicateur | Formule |
|---|---|
| **Croissance du CA** | $(\text{CA}_M - \text{CA}_{M-1}) / \text{CA}_{M-1}$ |
| **Seuil de rentabilité** | $(\text{Charges totales} \times \text{Part fixe paramétrée}) / \text{Taux de marge brute}$ |
| **Rotation des stocks (annualisée)** | $\text{CMV annualisé} / \text{Stock moyen}$ |
| **Durée moyenne de stockage (DIO)** | $365 / \text{Rotation des stocks}$ |
| **Délai moyen règlement assurances (DSO)** | $(\text{Créances Assurances} / \text{CA Assurances mensuel moyen}) \times 30$ |
| **Délai moyen paiement fournisseurs (DPO)** | $(\text{Dettes Fournisseurs} / \text{Achats mensuels moyens}) \times 30$ |
| **Besoin en Fonds de Roulement (BFR)** | $\text{Stock Final} + \text{Créances Assurances} - \text{Dettes Fournisseurs}$ |
| **Couverture des échéances (30j)** | $\text{Trésorerie Disponible} / \text{Échéances Fournisseurs} \le 30\text{j}$ |
