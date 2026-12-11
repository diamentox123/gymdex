/**
 * Poprawki środowiska webowego (PWA), ładowane raz z `_layout.tsx`.
 *
 * `Alert.alert` w react-native-web jest pustą funkcją — bez tej łatki
 * potwierdzenia (usuń trening, import kopii) nic by nie robiły. Mapujemy je
 * na natywne okna przeglądarki: 0–1 przycisk → alert, 2 → confirm
 * (anuluj = przycisk ze stylem „cancel”), więcej → confirm po kolei.
 */
import { Alert, type AlertButton } from 'react-native';

export function webAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];
  if (list.length <= 1) {
    window.alert(text);
    list[0]?.onPress?.();
    return;
  }
  const cancel = list.find((b) => b.style === 'cancel');
  const actions = list.filter((b) => b !== cancel);
  // Kilka akcji (rzadkie): pytamy o każdą po kolei, pierwsza „OK” wygrywa.
  for (const b of actions) {
    const prompt = actions.length > 1 ? `${text}\n\n→ ${b.text ?? 'OK'}?` : text;
    if (window.confirm(prompt)) {
      b.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}

if (typeof window !== 'undefined') {
  (Alert as unknown as { alert: typeof webAlert }).alert = webAlert;
}
