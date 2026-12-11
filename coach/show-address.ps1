# Panda Coach - wypisuje adres PC dla PWA (Profil -> Trener na zywo). Tylko na ekran.
# Uruchom: powershell -ExecutionPolicy Bypass -File <repo>\coach\show-address.ps1
param([switch]$NoPause)
$dns = ''
$why = ''
try {
  $raw = (& tailscale status --json 2>$null | Out-String)
  if (-not $raw.Trim()) { throw 'tailscale status --json nic nie zwrocil (czy Tailscale dziala i jest zalogowany?)' }
  $ts = $raw | ConvertFrom-Json
  if ($ts.Self -and $ts.Self.DNSName) { $dns = ([string]$ts.Self.DNSName).TrimEnd('.') }
  if (-not $dns -and $ts.CertDomains) { $dns = [string]@($ts.CertDomains)[0] }
  if (-not $dns) { $why = 'brak Self.DNSName i CertDomains (wlacz MagicDNS i HTTPS w panelu Tailscale -> DNS)' }
} catch {
  $why = $_.Exception.Message
}
if ($dns) {
  Write-Host ''
  Write-Host "  https://${dns}:8443" -ForegroundColor Green
  Write-Host ''
  Write-Host '  (ten sam host co HQ, tylko port :8443)'
} else {
  Write-Host "Nie udalo sie ustalic adresu: $why" -ForegroundColor Red
  Write-Host 'Recznie: tailscale serve status  -> adres w linii z :8443'
}
if (-not $NoPause) { Read-Host 'Enter, aby zamknac' | Out-Null }
