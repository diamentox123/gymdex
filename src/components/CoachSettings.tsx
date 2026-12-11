/**
 * Profil → „Trener na żywo" (tylko PWA). Adres PC i klucz urządzenia trzymamy
 * w localStorage (`panda-coach-config`) — nigdy w bazie, więc nie trafiają do
 * eksportu kopii JSON.
 */
import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Button, Text } from '@/components/ui';
import { useTheme, Spacing, Radius } from '@/theme';
import { isValidKey, normalizeUrl } from '@/lib/coach-core';
import {
  checkCoachConnection,
  clearCoachChat,
  coachSupported,
  loopbackAllowed,
  readCoachConfig,
  saveCoachConfig,
  type ConnectionResult,
} from '@/lib/coach-sync';

const RESULT_TEXT: Record<ConnectionResult, string> = {
  ok: 'Połączono',
  badKey: 'Zły klucz',
  offline: 'Brak połączenia z PC',
};

export function CoachSettings() {
  return coachSupported ? <CoachSettingsInner /> : null;
}

function CoachSettingsInner() {
  const { c } = useTheme();
  const [url, setUrl] = useState(() => readCoachConfig().url ?? '');
  const [key, setKey] = useState(() => readCoachConfig().key ?? '');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [checking, setChecking] = useState(false);

  const validate = (): string | null => {
    if (!normalizeUrl(url, loopbackAllowed())) return 'Adres musi mieć postać https://…ts.net:8443';
    if (!isValidKey(key)) return 'Klucz ma 28 znaków (7 grup po 4)';
    return null;
  };

  const save = () => {
    const err = validate();
    if (err) return setMsg({ text: err, ok: false });
    saveCoachConfig({ url: normalizeUrl(url, loopbackAllowed())!, key: key.trim() });
    setMsg({ text: 'Zapisano', ok: true });
  };

  const check = async () => {
    const err = validate();
    if (err) return setMsg({ text: err, ok: false });
    setChecking(true);
    const r = await checkCoachConnection(url, key);
    setChecking(false);
    setMsg({ text: RESULT_TEXT[r], ok: r === 'ok' });
  };

  const removeKey = () => {
    setKey('');
    saveCoachConfig({ url, key: '' });
    clearCoachChat(); // wątek i niewysłane wiadomości czatu (K41)
    setMsg({ text: 'Klucz usunięty', ok: true });
  };

  const field = [styles.input, { color: c.text, backgroundColor: c.inputBg, borderColor: c.border }];

  return (
    <View style={{ gap: Spacing.sm }}>
      <Text variant="caption" color={c.textSecondary}>
        Wysyła trwający trening do komputera z HQ; propozycje trenera pojawiają się pod ćwiczeniami.
      </Text>
      <Text variant="label" weight="700">
        Adres PC
      </Text>
      <TextInput
        value={url}
        onChangeText={setUrl}
        placeholder="https://…ts.net:8443"
        placeholderTextColor={c.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        accessibilityLabel="Adres PC"
        style={field}
      />
      <Text variant="label" weight="700">
        Klucz urządzenia
      </Text>
      <TextInput
        value={key}
        onChangeText={setKey}
        placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
        placeholderTextColor={c.textMuted}
        autoCapitalize="characters"
        autoCorrect={false}
        secureTextEntry
        accessibilityLabel="Klucz urządzenia"
        style={field}
      />
      {msg ? (
        <Text variant="label" weight="700" color={msg.ok ? c.success : c.danger} accessibilityLiveRegion="polite">
          {msg.text}
        </Text>
      ) : null}
      <Button title="Zapisz" onPress={save} />
      <Button title="Sprawdź połączenie" variant="secondary" onPress={check} loading={checking} />
      <Button title="Usuń klucz" variant="ghost" onPress={removeKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    fontSize: 16,
  },
});
