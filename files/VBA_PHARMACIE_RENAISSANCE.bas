Attribute VB_Name = "ModPilotagePharmacie"
Option Explicit

' ==============================================================================
' MODULE VBA : PILOTAGE FINANCIER - PHARMACIE RENAISSANCE (TOGO)
' ==============================================================================
' Installation (30 secondes) :
'   1. Ouvrir PHARMACIE_RENAISSANCE_PILOTAGE_FINANCIER.xlsx
'   2. Enregistrer sous -> Classeur Excel prenant en charge les macros (*.xlsm)
'   3. Appuyer sur Alt + F11 -> Menu Fichier -> Importer un fichier...
'   4. Sélectionner VBA_PHARMACIE_RENAISSANCE.bas
'   5. Sur l'onglet DASHBOARD, insérer ou affecter ces 6 macros aux boutons.
' ==============================================================================

' BOUTON 1 : ACTUALISER LES DONNÉES
Public Sub ActualiserDonnees()
    On Error GoTo ErrHandler
    Application.ScreenUpdating = False
    Application.Calculation = xlCalculationAutomatic
    ThisWorkbook.RefreshAll
    Application.CalculateFullRebuild
    Application.ScreenUpdating = True
    MsgBox "Toutes les données, formules et graphiques de la PHARMACIE RENAISSANCE ont été actualisés.", _
           vbInformation, "Actualisation terminée"
    Exit Sub
ErrHandler:
    Application.ScreenUpdating = True
    MsgBox "Erreur lors de l'actualisation : " & Err.Description, vbExclamation, "Erreur"
End Sub

' BOUTON 2 : GÉNÉRER LE BILAN DU MOIS (EN UN CLIC)
Public Sub GenererBilanMensuel()
    On Error GoTo ErrHandler
    Dim wsParam As Worksheet
    Dim wsRap As Worksheet
    Dim wsAlert As Worksheet
    Dim moisStr As String
    Dim moisNum As Integer
    Dim nbAlertes As Long
    Dim statutBilan As String

    Set wsParam = ThisWorkbook.Sheets("PARAMÈTRES")
    Set wsRap = ThisWorkbook.Sheets("RAPPORT MENSUEL")
    Set wsAlert = ThisWorkbook.Sheets("ALERTES & ARCHIVES")

    moisStr = InputBox("Sélectionnez le numéro du mois à générer (1 = Janvier ... 12 = Décembre) :", _
                       "GÉNÉRER LE BILAN DU MOIS", CStr(wsParam.Range("B10").Value))
    If Trim(moisStr) = "" Then Exit Sub

    If Not IsNumeric(moisStr) Or Val(moisStr) < 1 Or Val(moisStr) > 12 Then
        MsgBox "Veuillez saisir un numéro de mois valide entre 1 et 12.", vbExclamation, "Mois invalide"
        Exit Sub
    End If

    moisNum = CInt(moisStr)
    Application.ScreenUpdating = False
    wsParam.Range("B10").Value = moisNum
    Application.CalculateFullRebuild

    nbAlertes = Application.WorksheetFunction.CountIf(wsAlert.Range("C6:C16"), "ALERTE")
    statutBilan = CStr(wsRap.Range("D4").Value)

    wsRap.Activate
    wsRap.Range("A1").Select
    Application.ScreenUpdating = True

    Dim msg As String
    msg = "Bilan généré pour : " & wsParam.Range("B11").Value & " " & wsParam.Range("B9").Value & vbCrLf & _
          "Statut comptable : " & statutBilan & vbCrLf & _
          "Alertes critiques détectées : " & nbAlertes & vbCrLf & vbCrLf & _
          "Souhaitez-vous exporter immédiatement ce bilan de 7 pages en PDF ?"

    If MsgBox(msg, vbQuestion + vbYesNo, "Bilan Mensuel Prêt") = vbYes Then
        ExporterRapportPDF
    End If
    Exit Sub
ErrHandler:
    Application.ScreenUpdating = True
    MsgBox "Erreur lors de la génération du bilan : " & Err.Description, vbExclamation, "Erreur"
End Sub

' BOUTON 3 : EXPORTER LE RAPPORT MENSUEL EN PDF (7 PAGES A4)
Public Sub ExporterRapportPDF()
    On Error GoTo ErrHandler
    Dim wsParam As Worksheet
    Dim wsRap As Worksheet
    Dim dossier As String
    Dim nomFichier As String
    Dim cheminComplet As String

    Set wsParam = ThisWorkbook.Sheets("PARAMÈTRES")
    Set wsRap = ThisWorkbook.Sheets("RAPPORT MENSUEL")

    Application.CalculateFullRebuild
    dossier = ThisWorkbook.Path
    If dossier = "" Then dossier = Environ("USERPROFILE") & "\Desktop"

    nomFichier = "BILAN_PHARMACIE_RENAISSANCE_" & UCase(wsParam.Range("B11").Value) & "_" & wsParam.Range("B9").Value & ".pdf"
    cheminComplet = dossier & "\" & nomFichier

    wsRap.ExportAsFixedFormat _
        Type:=xlTypePDF, _
        Filename:=cheminComplet, _
        Quality:=xlQualityStandard, _
        IncludeDocProperties:=True, _
        IgnorePrintAreas:=False, _
        OpenAfterPublish:=True

    MsgBox "Rapport PDF exporté avec succès :" & vbCrLf & cheminComplet, vbInformation, "Export PDF réussi"
    Exit Sub
ErrHandler:
    MsgBox "Erreur lors de l'export PDF : " & Err.Description, vbExclamation, "Erreur Export PDF"
End Sub

' BOUTON 4 : CONSULTER LES ALERTES
Public Sub ConsulterAlertes()
    Application.CalculateFullRebuild
    ThisWorkbook.Sheets("ALERTES & ARCHIVES").Activate
    ThisWorkbook.Sheets("ALERTES & ARCHIVES").Range("A1").Select
End Sub

' BOUTON 5 : CONSULTER LA RENTABILITÉ
Public Sub ConsulterRentabilite()
    Application.CalculateFullRebuild
    ThisWorkbook.Sheets("COMPTE EXPLOITATION").Activate
    ThisWorkbook.Sheets("COMPTE EXPLOITATION").Range("A1").Select
End Sub

' BOUTON 6 : CLÔTURER LE MOIS (ARCHIVAGE SÉCURISÉ SANS SUPPRIMER LES DONNÉES SOURCES)
Public Sub CloturerMois()
    On Error GoTo ErrHandler
    Dim wsParam As Worksheet
    Dim wsRap As Worksheet
    Dim wsArch As Worksheet
    Dim periode As String
    Dim statut As String
    Dim nextRow As Long
    Dim r As Long

    Set wsParam = ThisWorkbook.Sheets("PARAMÈTRES")
    Set wsRap = ThisWorkbook.Sheets("RAPPORT MENSUEL")
    Set wsArch = ThisWorkbook.Sheets("ALERTES & ARCHIVES")

    Application.CalculateFullRebuild
    periode = wsParam.Range("B11").Value & " " & wsParam.Range("B9").Value
    statut = CStr(wsRap.Range("D4").Value)

    If MsgBox("Voulez-vous archiver la clôture de : " & periode & " (" & statut & ") ?" & vbCrLf & _
              "Les données sources seront intégralement conservées.", _
              vbQuestion + vbYesNo, "Confirmation Clôture Mensuelle") <> vbYes Then
        Exit Sub
    End If

    ' Trouver la première ligne libre dans le tableau d'archives (lignes 21 à 200)
    nextRow = 21
    For r = 21 To 200
        If Trim(CStr(wsArch.Cells(r, 2).Value)) = "" Then
            nextRow = r
            Exit For
        End If
    Next r

    wsArch.Cells(nextRow, 1).Value = Date
    wsArch.Cells(nextRow, 1).NumberFormat = "dd/mm/yyyy"
    wsArch.Cells(nextRow, 2).Value = periode
    wsArch.Cells(nextRow, 3).Value = wsRap.Range("B8").Value   ' CA Net
    wsArch.Cells(nextRow, 4).Value = wsRap.Range("B13").Value  ' Marge Brute
    wsArch.Cells(nextRow, 5).Value = wsRap.Range("B15").Value  ' Charges Expl.
    wsArch.Cells(nextRow, 6).Value = wsRap.Range("B17").Value  ' Résultat Net
    wsArch.Cells(nextRow, 7).Value = wsRap.Range("B18").Value  ' Trésorerie
    wsArch.Cells(nextRow, 8).Value = "Clôturé (" & statut & ")"

    wsArch.Activate
    wsArch.Cells(nextRow, 1).Select
    MsgBox "Clôture de " & periode & " archivée à la ligne " & nextRow & " sans modifier les données sources.", _
           vbInformation, "Clôture enregistrée"
    Exit Sub
ErrHandler:
    MsgBox "Erreur lors de la clôture : " & Err.Description, vbExclamation, "Erreur Clôture"
End Sub
