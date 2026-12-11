/**
 * Wejście/wyjście plików kopii zapasowej — web/PWA.
 *
 * Import: ukryty `<input type="file">` — na iPhonie otwiera Pliki / iCloud
 * Drive. Eksport: arkusz „Udostępnij” z plikiem (Web Share Level 2, iOS 15+:
 * „Zachowaj w Plikach”), a gdy go brak — zwykłe pobranie pliku.
 */

/** Poprzedni, niezamknięty wybór pliku (np. Safari < 16.4 nie wysyła `cancel`). */
let pendingPick: (() => void) | null = null;

/** Wybór pliku .json. null = anulowano. Obietnica zawsze się rozstrzyga. */
export function pickBackupText(): Promise<string | null> {
  pendingPick?.();
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      pendingPick = null;
      window.removeEventListener('focus', onFocus);
      input.remove();
      fn();
    };
    // Starsze Safari nie zgłasza anulowania: po powrocie fokusu bez pliku uznajemy wybór za anulowany.
    const onFocus = () =>
      setTimeout(() => {
        if (!input.files?.length) finish(() => resolve(null));
      }, 1500);
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      finish(() =>
        file ? file.text().then(resolve, () => reject(new Error('Nie udało się odczytać pliku.'))) : resolve(null)
      );
    });
    input.addEventListener('cancel', () => finish(() => resolve(null)));
    pendingPick = () => finish(() => resolve(null));
    document.body.appendChild(input);
    window.addEventListener('focus', onFocus);
    input.click();
  });
}

export async function shareText(text: string, fileName: string, title: string): Promise<string | null> {
  const type = fileName.endsWith('.csv') ? 'text/csv' : 'application/json';
  const file = new File([text], fileName, { type });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return null;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null; // użytkownik zamknął arkusz
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return `Zapisano plik ${fileName} w Pobranych.`;
}
