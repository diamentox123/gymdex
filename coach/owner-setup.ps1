# Panda Coach - jednorazowa konfiguracja na PC wlasciciela (Z5).
# Uruchom: powershell -ExecutionPolicy Bypass -File <repo>\coach\owner-setup.ps1
# 1) nowy klucz (do .env tylko SHA-256), 2) tailscale serve :8443 (tailnet only),
# 3) autostart odbiornika, 4) adres do wpisania w PWA. Niczego nie wysyla poza ten PC.
$ErrorActionPreference = 'Stop'
$coach = $PSScriptRoot
$data = Join-Path $env:USERPROFILE '.panda-coach'
$envFile = Join-Path $data '.env'

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }

# --- 1. Klucz ---
Step '1/4 Klucz urzadzenia'
$key = (& node (Join-Path $coach 'gen-key.mjs') --key-only).Trim()
if ($LASTEXITCODE -ne 0 -or -not $key) { throw 'gen-key.mjs nie zadzialal (czy Node 22 jest w PATH?)' }

# Login Tailscale tego PC -> PANDA_COACH_TS_LOGIN (iPhone jest na tym samym koncie).
$ts = & tailscale status --json | ConvertFrom-Json
$login = $ts.User."$($ts.Self.UserID)".LoginName
if ($login) {
  $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^#?\s*PANDA_COACH_TS_LOGIN=' })
  $lines += "PANDA_COACH_TS_LOGIN=$login"
  Set-Content -Path $envFile -Value $lines -Encoding ascii
}
Write-Host "Zapisano SHA-256 klucza w $envFile (sam klucz nie jest nigdzie zapisany)."

Add-Type -AssemblyName System.Windows.Forms
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Panda Coach - klucz urzadzenia (pokazany tylko raz)'
$form.Width = 1100; $form.Height = 300; $form.StartPosition = 'CenterScreen'; $form.TopMost = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = "$key`n`nZrob zdjecie albo przepisz do PWA: Profil -> Trener na zywo. Zamknij okno, aby kontynuowac."
$label.Font = New-Object System.Drawing.Font('Consolas', 26, [System.Drawing.FontStyle]::Bold)
$label.Dock = 'Fill'; $label.TextAlign = 'MiddleCenter'
$form.Controls.Add($label)
[void]$form.ShowDialog()
Write-Host "Klucz: $key" -ForegroundColor Yellow
$key = $null

# --- 2. tailscale serve (tailnet only, nigdy Funnel) ---
Step '2/4 tailscale serve --https=8443 -> http://127.0.0.1:4780'
$serveArgs = @('serve', '--bg', '--https=8443', 'http://127.0.0.1:4780')
& tailscale @serveArgs
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Potrzebne uprawnienia administratora - zatwierdz okno UAC.' -ForegroundColor Yellow
  $p = Start-Process tailscale -ArgumentList $serveArgs -Verb RunAs -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "tailscale serve zakonczyl sie kodem $($p.ExitCode)" }
}
& tailscale serve status

# --- 3. Autostart odbiornika (skrot -> start-coach.cmd z petla restartu) ---
Step '3/4 Autostart odbiornika'
$startup = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $startup 'Panda Coach.lnk'
$shell = New-Object -ComObject WScript.Shell
$sc = $shell.CreateShortcut($lnk)
$sc.TargetPath = Join-Path $coach 'start-coach.cmd'
$sc.WorkingDirectory = $coach
$sc.WindowStyle = 7
$sc.Description = 'Panda Coach - odbiornik trenera na zywo (127.0.0.1:4780)'
$sc.Save()
Write-Host "Skrot: $lnk"
if (Get-NetTCPConnection -LocalPort 4780 -State Listen -ErrorAction SilentlyContinue) {
  Write-Host 'Odbiornik juz dziala - przeladuje sie sam po zmianie .env.'
} else {
  Start-Process -FilePath (Join-Path $coach 'start-coach.cmd') -WorkingDirectory $coach -WindowStyle Minimized
  Write-Host 'Uruchomiono odbiornik (zminimalizowane okno "Panda Coach").'
}

# --- 4. Adres dla PWA (tylko na ekran) ---
Step '4/4 Adres PC do wpisania w PWA'
$dns = $ts.Self.DNSName.TrimEnd('.')
Write-Host "https://${dns}:8443" -ForegroundColor Green
Write-Host "`nGotowe. Na iPhonie: Tailscale wlaczony, PWA -> Profil -> Trener na zywo -> adres + klucz -> Sprawdz polaczenie."
Read-Host 'Enter, aby zamknac'
