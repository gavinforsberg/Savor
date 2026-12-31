; Offline, per-user installer for Savor for Windows.
; Pass the absolute paths of APP_DIR and OUT_FILE and the VERSION to makensis.
Unicode True
RequestExecutionLevel user
SetCompressor zlib
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!define REG_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\app.savor.cookbook"

Name "Savor"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Savor"
BrandingText "Savor  ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Savor"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Savor for Windows 11"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Savor contributors"

!define MUI_ICON "${ROOT}\Savor.ico"
!define MUI_UNICON "${ROOT}\Savor.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install Savor"
!define MUI_WELCOMEPAGE_TEXT "Keep your recipes, photos and shopping list together, even when offline.$\r$\n$\r$\nSetup adds Savor to your Start menu. Your recipes stay in a local SQLite database for your Windows account.$\r$\n$\r$\nThis offline build is for Windows 11 x64. Close Savor before upgrading."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Savor.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Remove Savor from this account? Your local recipes, recovery copies and exports will be preserved."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This package requires 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd

Section "Savor"
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*.*"
  File "${ROOT}\Savor.ico"
  File "${ROOT}\updates\Savor.Update.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Savor.lnk" "$INSTDIR\Savor.exe" "" "$INSTDIR\Savor.ico"
  WriteRegStr HKCU "${REG_KEY}" "DisplayName" "Savor"
  WriteRegStr HKCU "${REG_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REG_KEY}" "DisplayIcon" "$INSTDIR\Savor.ico"
  WriteRegStr HKCU "${REG_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REG_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REG_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REG_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${REG_KEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ClearErrors
  Delete "$INSTDIR\Savor.exe"
  IfErrors 0 +3
    MessageBox MB_ICONEXCLAMATION "Close Savor, then run the uninstaller again."
    Abort
  Delete "$INSTDIR\Savor.Update.exe"
  Delete "$SMPROGRAMS\Savor.lnk"
  Delete "$INSTDIR\Savor.ico"
  !include "${ROOT}\.cache\remove-installed.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${REG_KEY}"
SectionEnd
