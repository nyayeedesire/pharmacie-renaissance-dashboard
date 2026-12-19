# GUIDE D'UTILISATION — TABLEAU DE BORD FINANCIER PHARMACIE RENAISSANCE (TOGO)

## 1. Présentation des fichiers livrés

| Fichier | Rôle |
|---|---|
| `PHARMACIE_RENAISSANCE_PILOTAGE_FINANCIER.xlsx` | **Classeur principal** pré-rempli avec 6 mois de données d'exemple réalistes (Janvier–Juin 2026, FCFA, marquées `EXEMPLE`) pour tester immédiatement tous les indicateurs, graphiques et le rapport mensuel. |
| `PHARMACIE_RENAISSANCE_MODELE_VIERGE.xlsx` | **Modèle vierge de production** identique (17 feuilles, 0 erreur de formule), prêt pour démarrer la saisie réelle de l'officine. |
| `RAPPORT_MENSUEL_EXEMPLE_JUIN_2026.pdf` | Exemple réel d'export PDF 7 pages généré depuis l'onglet `RAPPORT MENSUEL` pour Juin 2026. |
| `VBA_PHARMACIE_RENAISSANCE.bas` | Code VBA des 6 boutons automatisés (actualisation, génération bilan, export PDF en 1 clic, alertes, rentabilité, clôture mensuelle). |
| `DOCUMENTATION_DES_CALCULS.md` | Détail complet de toutes les formules comptables et financières (SYSCOHADA révisé). |
| `JOURNAL_DES_CORRECTIONS.md` | Journal d'audit, contrôles de fiabilité implémentés et procédure de migration des données historiques. |

---

## 2. Code couleur & ergonomie

- **Cellules bleu clair (`#E8F1FB`, texte bleu foncé)** : cellules de **saisie manuelle** autorisée.
- **Cellules blanches / grises / dorées** : **calculs automatiques** (ne pas écraser les formules).
- **Vert** : situation satisfaisante / encaissement / objectif atteint.
- **Orange** : vigilance / paiement partiel / mois provisoire.
- **Rouge** : anomalie / retard critique / doublon / écart de rapprochement.

---

## 3. Routine quotidienne (3 minutes / jour)

1. Ouvrir l'onglet **`SAISIE JOURNALIÈRE`**.
2. Sur une nouvelle ligne, saisir la **Date** du jour.
3. Reporter depuis la clôture de caisse du logiciel de pharmacie :
   - **Espèces**, **TMoney**, **Flooz**, **Autres encaissements** (uniquement les ventes encaissées du jour — **ne jamais y inclure** un virement reçu d'une assurance pour une facture antérieure).
   - **INAM, AMU, SUNU, GRAS SAVOYE, ARMEE, AED, CDE** : saisir **uniquement la part prise en charge par l'assurance** (la participation patient est déjà dans les encaissements comptant).
   - **CA Logiciel Métier** : reporter le CA total affiché par le logiciel de pharmacie. Si la colonne **Écart Contrôle** affiche `0`, la journée est parfaitement rapprochée.

---

## 4. Routine hebdomadaire / au fil de l'eau

- **Réception d'une facture fournisseur** → saisir 1 ligne dans **`ACHATS FOURNISSEURS`** (UBIPHARM, UNIPHART, TEDIS, SOTOMED, CPA ou tout nouveau fournisseur ajouté dans `PARAMÈTRES`). Le contrôle anti-doublon et l'échéancier 7/15/30/60j se mettent à jour automatiquement.
- **Paiement d'un fournisseur (total ou partiel)** → saisir 1 ligne dans **`RÈGLEMENTS FOURNISSEURS`** avec le **N° de facture** et le **Compte débité**. La dette fournisseur et la trésorerie se mettent à jour immédiatement.
- **Émission d'un bordereau assurance** → saisir 1 ligne dans **`ASSURANCES`** (section 4). L'échéance et l'ancienneté sont calculées automatiquement selon le délai de l'organisme.
- **Réception d'un paiement assurance** → saisir 1 ligne dans **`RÈGLEMENTS ASSURANCES`** avec la **Référence bordereau** et le **Compte crédité**. Les paiements partiels et virements couvrant plusieurs bordereaux (1 ligne par bordereau) sont pris en charge.
- **Dépense / charge d'exploitation** → saisir 1 ligne dans **`CHARGES EXPLOITATION`** en distinguant le **Mois comptable** (période de la charge) et le **Montant payé / Date paiement** (impact trésorerie).
- **Transfert interne (ex : dépôt d'espèces en banque) ou remboursement capital d'emprunt** → saisir dans **`TRÉSORERIE`** (section 4 : Journal des transferts et opérations financières). Ces opérations ne faussent jamais le CA ni les charges d'exploitation.

---

## 5. Clôture de fin de mois & Génération du Bilan en 1 clic

1. Dans **`STOCKS`**, saisir la valeur du **Stock Final valorisé au coût** issue du logiciel métier (ou le CMV direct logiciel si fiable). Tant que cette valeur n'est pas saisie, le mois reste automatiquement marqué **`PROVISOIRE`**.
2. Dans **`TRÉSORERIE`** (colonne F), saisir le **Solde réel constaté** de chaque compte (caisse, TMoney, Flooz, banque) pour vérifier l'absence d'écart.
3. Dans **`PARAMÈTRES`** (cellule `B10`), choisir le **numéro du mois** (`1` à `12`).
4. Consulter **`ALERTES & ARCHIVES`** pour lever les éventuelles alertes.
5. Ouvrir **`RAPPORT MENSUEL`** : les **7 pages imprimables** (Résumé exécutif, Activité, Achats/Fournisseurs, Assurances, Charges/Rentabilité, Trésorerie, Diagnostic & 3 décisions prioritaires) sont déjà générées !
6. Exporter en PDF via **Fichier → Exporter → Créer PDF/XPS** (ou en un clic via le bouton VBA après import du module).

---

## 6. Distinction : Déjà opérationnel vs Macros VBA à installer

### Déjà 100 % opérationnel dans le fichier `.xlsx` (sans macro)
- Toutes les formules dynamiques sur les 17 onglets (`SOMME.SI.ENS`, `INDEX/EQUIV`, `NB.SI.ENS`, etc.).
- Les 16 cartes KPI et les 8 graphiques automatisés du `DASHBOARD`.
- Les 6 boutons de navigation par lien hypertexte sur le `DASHBOARD`.
- La mise à jour automatique du `RAPPORT MENSUEL` (7 pages) dès modification de `PARAMÈTRES!B10`.
- Les 11 contrôles automatiques d'`ALERTES & ARCHIVES`, le `BUDGET` et le `SIMULATEUR`.

### Fonctionnalités optionnelles nécessitant l'import du module VBA (`VBA_PHARMACIE_RENAISSANCE.bas`)
*(Non pré-injecté automatiquement car la sécurité standard de Microsoft Excel bloque l'accès programmatique au projet VBA)* :
- Boîte de dialogue interactive de choix du mois sur le bouton **GÉNÉRER LE BILAN DU MOIS**.
- Export automatique du PDF nommé `BILAN_PHARMACIE_RENAISSANCE_<MOIS>_<ANNÉE>.pdf` en un clic.
- Archivage automatique d'une ligne figée dans `ALERTES & ARCHIVES` lors du clic sur **CLÔTURER LE MOIS**.

**Installation en 30 secondes** : Enregistrer le `.xlsx` en `.xlsm` → `Alt + F11` → `Fichier → Importer un fichier` → choisir `VBA_PHARMACIE_RENAISSANCE.bas` → enregistrer.
