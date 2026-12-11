/**
 * Web: Screen Wake Lock API (Safari 16.4+). Brak wsparcia albo odmowa
 * (np. tryb oszczędzania energii) — po cichu pomijamy, bez błędów w konsoli.
 * Blokada znika po schowaniu karty, więc odnawiamy ją po powrocie.
 */
import { useEffect } from 'react';

type Sentinel = { release(): Promise<void> };
type WakeLockNav = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };

export function useKeepAwake(): void {
  useEffect(() => {
    const nav = navigator as WakeLockNav;
    if (!nav.wakeLock) return;
    let sentinel: Sentinel | null = null;
    let active = true;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock!
        .request('screen')
        .then((s) => {
          if (active) sentinel = s;
          else s.release().catch(() => {});
        })
        .catch(() => {});
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', acquire);
      sentinel?.release().catch(() => {});
    };
  }, []);
}
