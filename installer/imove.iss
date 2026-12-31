; SPDX-License-Identifier: GPL-3.0-or-later
; Installer dan uninstaller iMove, dibuat dengan Inno Setup 6.3 atau lebih baru.
;
; Isinya paket portable Velopack (iMove.exe kecil, Update.exe, dan folder current\), sehingga setelah dipasang iMove
; bisa memperbarui dirinya sendiri dari GitHub Releases tanpa menjalankan installer ini lagi.
;
; Biasanya dibangun oleh workflow .github/workflows/windows.yml. Untuk membangun sendiri di Windows:
;   1. cd prototype, lalu npm ci dan npm run build
;   2. dotnet publish app/iMove.csproj -c Release -o publish
;   3. vpk pack --packId iMove --packVersion 0.1.0 --packDir publish --mainExe iMove.exe --outputDir rilis
;   4. ekstrak rilis\iMove-win-Portable.zip ke folder portable
;   5. unduh Indonesian.isl ke folder installer (alamat dan SHA-256-nya ada di workflow)
;   6. iscc installer\imove.iss
;
; Hasilnya installer\keluaran\iMove-Setup-<versi>.exe.

#ifndef VersiAplikasi
  #define VersiAplikasi "0.1.0"
#endif
#ifndef VersiAngka
  #define VersiAngka VersiAplikasi
#endif
#define NamaAplikasi "iMove"
#define BerkasExe "iMove.exe"
; Harus sama dengan App.NamaMutex di app/App.xaml.cs.
#define NamaMutex "iMove-Aplikasi-6C373F6C"

[Setup]
; AppId jangan pernah diubah: Windows memakainya untuk mengenali versi lama saat memperbarui dan melepas.
AppId={{6C373F6C-8611-4959-9895-C100966938BC}
AppName={#NamaAplikasi}
AppVersion={#VersiAplikasi}
AppVerName={#NamaAplikasi} {#VersiAplikasi}
AppPublisher=Proyek iMove
AppPublisherURL=https://github.com/gillandghaz/imove
AppSupportURL=https://github.com/gillandghaz/imove/issues
AppUpdatesURL=https://github.com/gillandghaz/imove/releases
VersionInfoVersion={#VersiAngka}
VersionInfoProductName={#NamaAplikasi}
VersionInfoDescription=Installer {#NamaAplikasi}

; Dipasang per pengguna, tanpa hak admin, ke %LOCALAPPDATA%\Programs\iMove.
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\{#NamaAplikasi}
; Folder tetap, sama seperti rencana di docs/arsitektur.md, supaya pembaruan dan uninstall selalu di tempat yang sama.
DisableDirPage=yes
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

AppMutex={#NamaMutex}
CloseApplications=yes
SetupMutex={#NamaMutex}-Setup

UninstallDisplayName={#NamaAplikasi}
UninstallDisplayIcon={app}\{#BerkasExe}
SetupIconFile=..\app\ikon.ico
WizardStyle=modern

OutputDir=keluaran
OutputBaseFilename=iMove-Setup-{#VersiAplikasi}
Compression=lzma2/max
SolidCompression=yes

[Languages]
Name: "id"; MessagesFile: "Indonesian.isl"

[CustomMessages]
id.HapusDataPengguna=Hapus juga data iMove di komputer ini?%n%nIni termasuk nama panggilan, kontak keluarga, tempat tersimpan, kemajuan belajar, dan pengaturan.%n%nPilih Tidak kalau iMove mau dipasang lagi nanti dengan data yang sama.
id.WebView2BelumAda=iMove butuh Microsoft Edge WebView2 Runtime, yang biasanya sudah ada di Windows 10 dan 11, tetapi tidak ditemukan di komputer ini.%n%nPemasangan tetap dilanjutkan. Kalau iMove tidak mau terbuka, pasang WebView2 Runtime dari situs Microsoft, lalu buka iMove lagi.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
; Versi lama (termasuk yang sudah diperbarui Velopack) dibuang dulu supaya tidak tercampur dengan versi baru.
Type: filesandordirs; Name: "{app}\current"
Type: filesandordirs; Name: "{app}\packages"
Type: filesandordirs; Name: "{app}\web"

[UninstallDelete]
; Pembaruan Velopack menambah berkas yang tidak dicatat installer. Yang dihapus hanya folder milik Velopack dan
; log-nya, lalu folder program bila sudah kosong, supaya tidak pernah menghapus berkas lain milik pengguna.
; Data pengguna ada di folder lain (%LOCALAPPDATA%\iMove) dan ditangani di CurUninstallStepChanged.
Type: filesandordirs; Name: "{app}\current"
Type: filesandordirs; Name: "{app}\packages"
Type: files; Name: "{app}\*.log"
Type: dirifempty; Name: "{app}"

[Files]
Source: "..\portable\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "..\THIRD_PARTY_NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#NamaAplikasi}"; Filename: "{app}\{#BerkasExe}"
Name: "{autodesktop}\{#NamaAplikasi}"; Filename: "{app}\{#BerkasExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#BerkasExe}"; Description: "{cm:LaunchProgram,{#NamaAplikasi}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  KunciWebView2 = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function VersiWebView2Ada(Akar: Integer; Kunci: String): Boolean;
var
  Versi: String;
begin
  Result := RegQueryStringValue(Akar, Kunci, 'pv', Versi) and (Versi <> '') and (Versi <> '0.0.0.0');
end;

{ Lokasi pendaftaran WebView2 Runtime menurut dokumentasi Microsoft: per komputer dan per pengguna. }
function WebView2Terpasang: Boolean;
begin
  Result := VersiWebView2Ada(HKLM, 'SOFTWARE\WOW6432Node\' + KunciWebView2)
    or VersiWebView2Ada(HKLM, 'SOFTWARE\' + KunciWebView2)
    or VersiWebView2Ada(HKCU, 'Software\' + KunciWebView2);
end;

function InitializeSetup: Boolean;
begin
  if not WebView2Terpasang and not WizardSilent then
    MsgBox(CustomMessage('WebView2BelumAda'), mbInformation, MB_OK);
  Result := True;
end;

{ Data pengguna ada di %LOCALAPPDATA%\iMove (bukan di folder program), jadi hanya dihapus kalau pengguna memilihnya. }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  FolderData: String;
begin
  if CurUninstallStep <> usPostUninstall then Exit;
  FolderData := ExpandConstant('{localappdata}\iMove');
  if UninstallSilent or not DirExists(FolderData) then Exit;
  if MsgBox(CustomMessage('HapusDataPengguna'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
    DelTree(FolderData, True, True, True);
end;
