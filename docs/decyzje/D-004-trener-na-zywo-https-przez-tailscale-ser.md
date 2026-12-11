---
kod: D-004
tytul: Trener na żywo: HTTPS przez tailscale serve :8443 (tailnet only), CORS 1 origin
status: proponowana
data: 2026-12-11
autor: architekt
---

# D-004 — Trener na żywo: HTTPS przez tailscale serve :8443 (tailnet only), CORS 1 origin

## Kontekst
PWA z https://diamentox123.github.io woła PC; mixed content blokuje http. HQ zajmuje już serve na :443. Właściciel: nic publicznie, bez Funnel.

## Decyzja
Odbiornik wystawia tailscale serve --bg --https=8443 http://127.0.0.1:4780 z certyfikatem *.ts.net (tailnet only, osobny origin od HQ), a CORS zezwala tylko na dokładny origin https://diamentox123.github.io z preflightem (authorization, content-type; GET/PUT/POST; max-age 600), bez cookies i bez *.

## Konsekwencje
Ważny certyfikat bez własnej PKI; obcy origin i internet odcięte. Funnel zabroniony (kryterium K23). Zmianę serve wykonuje właściciel (Z5). iPhone musi mieć włączony Tailscale z MagicDNS; pełny adres ts.net nie trafia do repo.
