/**
 * Komunikat o problemie z trwałym zapisem danych (web/PWA): błąd odczytu bazy
 * przy starcie albo nieudany zapis do pamięci przeglądarki. Natywnie się nie
 * pokazuje (stan zawsze „w porządku”).
 */
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text } from '@/components/ui';
import { useStorageStatus } from '@/db/web/storage-status';
import { Radius, Spacing, useTheme } from '@/theme';

export function StorageBanner() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { loadFailed, saveFailed } = useStorageStatus();
  if (!loadFailed && !saveFailed) return null;

  const title = loadFailed ? 'Nie udało się wczytać Twoich danych' : 'Zmiany nie zapisują się w telefonie';
  const body = loadFailed
    ? 'Zapis jest wstrzymany, żeby nie nadpisać zapisanych treningów. Odśwież aplikację (zamknij ją i otwórz ponownie). Nie wprowadzaj teraz nowych danych.'
    : 'Pamięć przeglądarki odmówiła zapisu (np. brak miejsca). Ponawiam automatycznie. Nie zamykaj aplikacji i zrób eksport kopii: Profil → Eksportuj dane (JSON).';

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.box,
        { paddingTop: insets.top + Spacing.sm, backgroundColor: c.surface, borderColor: c.danger },
      ]}
    >
      <Text weight="700">{title}</Text>
      <Text variant="label" color={c.textSecondary} style={{ marginTop: Spacing.xs }}>
        {body}
      </Text>
      <Button
        size="sm"
        variant={loadFailed ? 'primary' : 'secondary'}
        fullWidth={false}
        style={{ marginTop: Spacing.sm, alignSelf: 'flex-start' }}
        title={loadFailed ? 'Odśwież' : 'Przejdź do eksportu'}
        onPress={() =>
          loadFailed && Platform.OS === 'web' ? window.location.reload() : router.push('/profile')
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 3,
    borderBottomLeftRadius: Radius.md,
    borderBottomRightRadius: Radius.md,
  },
});
