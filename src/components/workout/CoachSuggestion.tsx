/**
 * Karta „Trener AI" pod nagłówkiem ćwiczenia (tylko PWA, D-008). Nic nie
 * zmienia w treningu, dopóki użytkownik nie dotknie „Akceptuj".
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { useTheme, Spacing, Radius } from '@/theme';
import { useSettings } from '@/store/settings';
import { suggestionLabel } from '@/lib/coach-core';
import { decideSuggestion, useCoachSuggestion } from '@/lib/coach-sync';

export function CoachSuggestion({ liveId }: { liveId: string }) {
  const sg = useCoachSuggestion(liveId);
  const unit = useSettings((s) => s.unit());
  const { c } = useTheme();
  if (!sg) return null;
  const label = `Trener AI: ${suggestionLabel(sg, unit)}`;

  return (
    <View
      style={[styles.card, { backgroundColor: c.primaryMuted, borderColor: c.primary }]}
      accessibilityLabel={sg.note ? `${label}. ${sg.note}` : label}
    >
      <Text variant="body" weight="700" color={c.text}>
        {label}
      </Text>
      {sg.note ? (
        <Text variant="caption" color={c.textSecondary}>
          {sg.note}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          onPress={() => decideSuggestion(sg, 'accepted')}
          accessibilityRole="button"
          accessibilityLabel={`Akceptuj: ${suggestionLabel(sg, unit)}`}
          style={({ pressed }) => [styles.btn, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text variant="label" weight="700" color={c.onPrimary}>
            Akceptuj
          </Text>
        </Pressable>
        <Pressable
          onPress={() => decideSuggestion(sg, 'rejected')}
          accessibilityRole="button"
          accessibilityLabel="Odrzuć propozycję trenera"
          style={({ pressed }) => [
            styles.btn,
            { backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text variant="label" weight="700" color={c.text}>
            Odrzuć
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
});
