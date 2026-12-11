/**
 * Wejście/wyjście plików kopii zapasowej — natywnie (iOS/Android).
 * Wersja webowa (wybór pliku z iPhone'a, pobranie pliku): `backup-io.web.ts`.
 */
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

/** Wybór pliku .json z Plików / iCloud Drive. null = anulowano. */
export async function pickBackupText(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return new File(res.assets[0].uri).text();
}

/**
 * Udostępnia treść (schowek + arkusz udostępniania). Zwraca komunikat do
 * pokazania, gdy arkusz zawiódł, albo null.
 */
export async function shareText(text: string, _fileName: string, title: string): Promise<string | null> {
  try {
    await Clipboard.setStringAsync(text);
    await Share.share({ message: text, title });
    return null;
  } catch {
    return 'Dane skopiowano do schowka.';
  }
}
