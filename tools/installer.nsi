; The setup of BloodTray: one file, for one user, without administrator rights. tools\installer.ps1 builds it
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
!include Sections.nsh

!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BloodTray"
; What the app was called before 1.0.
!define KEY_BEFORE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Traylit"
; As the settings page writes it (host\native\place.cpp).
!define RUN "Software\Microsoft\Windows\CurrentVersion\Run"

Name "BloodTray"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\BloodTray"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
BrandingText "BloodTray ${VERSION}"

VIProductVersion "${NUMBERS}"
VIAddVersionKey "ProductName" "BloodTray"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "BloodTray setup"
VIAddVersionKey "CompanyName" "Pranshu Basak"
VIAddVersionKey "LegalCopyright" "MIT licence. Pranshu Basak, noqter and QUANT contributors"

!define MUI_ICON "${SOURCE}\assets\icon.ico"
!define MUI_UNICON "${SOURCE}\assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_RUN "$INSTDIR\BloodTray.exe"
!define MUI_FINISHPAGE_LINK "bloodtray.pranshubasak.site"
!define MUI_FINISHPAGE_LINK_LOCATION "https://bloodtray.pranshubasak.site"

!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Czech"

LangString NEEDS ${LANG_ENGLISH} "BloodTray needs Windows 10 or 11, 64-bit."
LangString NEEDS ${LANG_CZECH} "BloodTray potřebuje Windows 10 nebo 11, 64bitový."
LangString RUNS ${LANG_ENGLISH} "BloodTray is open. It will be closed now, and a job that is running will be stopped."
LangString RUNS ${LANG_CZECH} "BloodTray je otevřený. Teď se zavře a běžící úloha se zastaví."
LangString STUCK ${LANG_ENGLISH} "BloodTray did not close. Quit it from its icon beside the clock, then try again."
LangString STUCK ${LANG_CZECH} "BloodTray se nezavřel. Ukonči ho přes ikonu vedle hodin a zkus to znovu."
LangString DESKTOP ${LANG_ENGLISH} "Shortcut on the desktop"
LangString DESKTOP ${LANG_CZECH} "Zástupce na ploše"
LangString STARTS ${LANG_ENGLISH} "Start with Windows"
LangString STARTS ${LANG_CZECH} "Spouštět s Windows"
LangString FORGET ${LANG_ENGLISH} "Also delete BloodTray's settings and its list of results?$\n$\nThe files it made in your Downloads stay either way."
LangString FORGET ${LANG_CZECH} "Smazat i nastavení BloodTrayu a jeho seznam výsledků?$\n$\nSoubory, které vytvořil ve Stažených souborech, zůstanou tak jako tak."

; Ends a running BloodTray as the end of a Windows session does, so that it saves its settings first
; (host\native\host.cpp), and waits until it has gone. It leaves an open mutex behind for as long as it runs.
!macro CLOSE_BLOODTRAY un
Function ${un}CloseBloodTray
  FindWindow $0 "BloodTrayHost"
  ${If} $0 = 0
    Return
  ${EndIf}
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$(RUNS)" /SD IDOK IDOK +2
  Abort
  SendMessage $0 0x0016 1 1 /TIMEOUT=6000
  StrCpy $1 0
  ${Do}
    System::Call 'kernel32::OpenMutexW(i 0x00100000, i 0, w "Local\BloodTray") p .r2'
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
!insertmacro CLOSE_BLOODTRAY ""
!insertmacro CLOSE_BLOODTRAY "un."

; Removes the app as it was called before. Its own uninstaller closes it, and keeps the settings, which BloodTray
; takes over at its first start, and whatever the user has put into its folder.
Function RemoveTraylit
  ReadRegStr $3 HKCU "${KEY_BEFORE}" "InstallLocation"
  ${If} $3 == ""
  ${OrIfNot} ${FileExists} "$3\uninstall.exe"
    Return
  ${EndIf}
  ExecWait '"$3\uninstall.exe" /S _?=$3' $4
  ${If} $4 = 0
    ; Run so, it cannot remove itself.
    Delete "$3\uninstall.exe"
    RMDir "$3"
  ${EndIf}
FunctionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

Section "BloodTray"
  SectionIn RO
  Call CloseBloodTray
  Call RemoveTraylit
  SetOverwrite on
  !define INSTALL
  !include "${FILES}"
  !undef INSTALL
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\BloodTray.lnk" "$INSTDIR\BloodTray.exe"

  WriteRegStr HKCU "${KEY}" "DisplayName" "BloodTray"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\assets\icon.ico"
  WriteRegStr HKCU "${KEY}" "Publisher" "Pranshu Basak"
  WriteRegStr HKCU "${KEY}" "URLInfoAbout" "https://bloodtray.pranshubasak.site"
  WriteRegStr HKCU "${KEY}" "HelpLink" "https://github.com/PranshuBasak/BloodTray/issues"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $0
  ; The next section writes it again, if it is chosen.
  DeleteRegValue HKCU "${RUN}" "BloodTray"
SectionEnd

; Started by BloodTray itself to bring in a new version: it was open, so it comes back.
Function .onInstSuccess
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\BloodTray.exe"'
  ${EndIf}
FunctionEnd

Section "$(STARTS)" AUTOSTART
  WriteRegStr HKCU "${RUN}" "BloodTray" '"$INSTDIR\BloodTray.exe" --autostart'
SectionEnd

Section /o "$(DESKTOP)" ONDESKTOP
  CreateShortcut "$DESKTOP\BloodTray.lnk" "$INSTDIR\BloodTray.exe"
SectionEnd

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(NEEDS)" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  SetRegView 64
  ; An update leaves the start with Windows and the shortcut as the user has them.
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  ${If} $0 != ""
    ReadRegStr $1 HKCU "${RUN}" "BloodTray"
    ${If} $1 == ""
      !insertmacro UnselectSection ${AUTOSTART}
    ${EndIf}
  ${EndIf}
  ${If} ${FileExists} "$DESKTOP\BloodTray.lnk"
  ${OrIf} ${FileExists} "$DESKTOP\Traylit.lnk"
    !insertmacro SelectSection ${ONDESKTOP}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Call un.CloseBloodTray
  ; File by file, and folders only when they are empty: what someone else put there is not ours to delete.
  !include "${FILES}"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\BloodTray.lnk"
  Delete "$DESKTOP\BloodTray.lnk"
  DeleteRegKey HKCU "${KEY}"
  ; What the settings page writes for "Start with Windows".
  DeleteRegValue HKCU "${RUN}" "BloodTray"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(FORGET)" /SD IDNO IDNO +2
  RMDir /r "$APPDATA\BloodTray"
SectionEnd
