/**
 * Wejście/wyjście plików kopii zapasowej — web/PWA.
 *
 * Import: ukryty `<input type="file">` — na iPhonie otwiera Pliki / iCloud
 * Drive. Eksport: arkusz „Udostępnij” z plikiem (Web Share Level 2, iOS 15+:
 * „Zachowaj w Plikach”), a gdy go brak — zwykłe pobranie pliku.
 */

/** Wybór pliku .json. null = anulowano. */
export function pickBackupText(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      file.text().then(resolve, () => reject(new Error('Nie udało się odczytać pliku.')));
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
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
