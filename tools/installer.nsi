; The setup of Traylit: one file, for one user, without administrator rights. tools\installer.ps1 builds it
; and gives it VERSION, NUMBERS (four of them), SOURCE, FILES (what to install and remove) and OUTPUT.
Unicode true
SetCompressor /SOLID lzma
ManifestDPIAware true
RequestExecutionLevel user

!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!include WinVer.nsh
!include FileFunc.nsh

!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Traylit"

Name "Traylit"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Traylit"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
BrandingText "Traylit ${VERSION}"

VIProductVersion "${NUMBERS}"
VIAddVersionKey "ProductName" "Traylit"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Traylit setup"
VIAddVersionKey "CompanyName" "Pranshu Basak"
VIAddVersionKey "LegalCopyright" "MIT licence. Pranshu Basak, noqter and QUANT contributors"

!define MUI_ICON "${SOURCE}\assets\icon.ico"
!define MUI_UNICON "${SOURCE}\assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_RUN "$INSTDIR\Traylit.exe"
!define MUI_FINISHPAGE_LINK "traylit.pranshubasak.site"
!define MUI_FINISHPAGE_LINK_LOCATION "https://traylit.pranshubasak.site"

!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Czech"

LangString NEEDS ${LANG_ENGLISH} "Traylit needs Windows 10 or 11, 64-bit."
LangString NEEDS ${LANG_CZECH} "Traylit potřebuje Windows 10 nebo 11, 64bitový."
LangString RUNS ${LANG_ENGLISH} "Traylit is open. It will be closed now, and a job that is running will be stopped."
LangString RUNS ${LANG_CZECH} "Traylit je otevřený. Teď se zavře a běžící úloha se zastaví."
LangString STUCK ${LANG_ENGLISH} "Traylit did not close. Quit it from its icon beside the clock, then try again."
LangString STUCK ${LANG_CZECH} "Traylit se nezavřel. Ukonči ho přes ikonu vedle hodin a zkus to znovu."
LangString DESKTOP ${LANG_ENGLISH} "Shortcut on the desktop"
LangString DESKTOP ${LANG_CZECH} "Zástupce na ploše"
LangString FORGET ${LANG_ENGLISH} "Also delete Traylit's settings and its list of results?$\n$\nThe files it made in your Downloads stay either way."
LangString FORGET ${LANG_CZECH} "Smazat i nastavení Traylitu a jeho seznam výsledků?$\n$\nSoubory, které vytvořil ve Stažených souborech, zůstanou tak jako tak."

; Ends a running Traylit as the end of a Windows session does, so that it saves its settings first
; (host\native\host.cpp), and waits until it has gone. It leaves an open mutex behind for as long as it runs.
!macro CLOSE_TRAYLIT un
Function ${un}CloseTraylit
  FindWindow $0 "TraylitHost"
  ${If} $0 = 0
    Return
  ${EndIf}
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$(RUNS)" /SD IDOK IDOK +2
  Abort
  SendMessage $0 0x0016 1 1 /TIMEOUT=6000
  StrCpy $1 0
  ${Do}
    System::Call 'kernel32::OpenMutexW(i 0x00100000, i 0, w "Local\Traylit") p .r2'
    ${If} $2 = 0
      ; Windows holds on to the program's file a moment longer.
      Sleep 300
      Return
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r2)'
    Sleep 200
    IntOp $1 $1 + 1
  ${LoopUntil} $1 > 60
  MessageBox MB_OK|MB_ICONSTOP "$(STUCK)" /SD IDOK
  SetErrorLevel 3
  Abort
FunctionEnd
!macroend
!insertmacro CLOSE_TRAYLIT ""
!insertmacro CLOSE_TRAYLIT "un."

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(NEEDS)" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

Section "Traylit"
  SectionIn RO
  Call CloseTraylit
  SetOverwrite on
  !define INSTALL
  !include "${FILES}"
  !undef INSTALL
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Traylit.lnk" "$INSTDIR\Traylit.exe"

  WriteRegStr HKCU "${KEY}" "DisplayName" "Traylit"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\assets\icon.ico"
  WriteRegStr HKCU "${KEY}" "Publisher" "Pranshu Basak"
  WriteRegStr HKCU "${KEY}" "URLInfoAbout" "https://traylit.pranshubasak.site"
  WriteRegStr HKCU "${KEY}" "HelpLink" "https://github.com/PranshuBasak/Traylit/issues"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $0
SectionEnd

; Started by Traylit itself to bring in a new version: it was open, so it comes back.
Function .onInstSuccess
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\Traylit.exe"'
  ${EndIf}
FunctionEnd

Section /o "$(DESKTOP)"
  CreateShortcut "$DESKTOP\Traylit.lnk" "$INSTDIR\Traylit.exe"
SectionEnd

Section "Uninstall"
  Call un.CloseTraylit
  ; File by file, and folders only when they are empty: what someone else put there is not ours to delete.
  !include "${FILES}"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Traylit.lnk"
  Delete "$DESKTOP\Traylit.lnk"
  DeleteRegKey HKCU "${KEY}"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(FORGET)" /SD IDNO IDNO +2
  RMDir /r "$APPDATA\Traylit"
SectionEnd
