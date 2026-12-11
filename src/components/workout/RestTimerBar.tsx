/**
 * Pływający pasek timera odpoczynku. Odlicza w czasie rzeczywistym,
 * pozwala dodać/odjąć czas i pominąć. Po upływie czasu — haptyka + auto
 * ukrycie. Powiadomienie systemowe planowane jest przy starcie timera.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, Platform } from 'react-native';
import { Text } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useTheme, Spacing, Radius } from '@/theme';
import { useWorkout } from '@/store/workout';
import { useSettings } from '@/store/settings';
import { formatDuration } from '@/lib/format';
import { hapticSuccess, hapticTick } from '@/lib/haptics';
import { cancelRestNotification } from '@/lib/notifications';
import { playCountdownBeep, playRestDone } from '@/lib/sound';
import { useSoundPrefs } from '@/store/sound-prefs';
import { INITIAL_SIGNAL_STATE, remainingSeconds, stepRestSignals, type RestSignalState } from '@/lib/rest-timer';

export function RestTimerBar() {
  const { c } = useTheme();
  const rest = useWorkout((s) => s.rest);
  const stopRest = useWorkout((s) => s.stopRest);
  const addRestTime = useWorkout((s) => s.addRestTime);
  const soundOn = useSettings((s) => s.settings?.restSound ?? true);
  const countdownBeeps = useSoundPrefs((s) => s.countdownBeeps);
  const [now, setNow] = useState(Date.now());
  const [flash, setFlash] = useState(false);
  const signalRef = useRef<RestSignalState>(INITIAL_SIGNAL_STATE);

  useEffect(() => {
    if (!rest.active) return;
    signalRef.current = INITIAL_SIGNAL_STATE;
    setFlash(false);
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 250);
    // Po wybudzeniu aplikacji (iOS zamraża timery) odśwież od razu ze znacznika czasu.
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [rest.active, rest.endsAt]);

  const remaining = remainingSeconds(rest.endsAt, now);

  useEffect(() => {
    if (!rest.active) return;
    const sig = stepRestSignals(signalRef.current, rest.endsAt, now, countdownBeeps);
    signalRef.current = sig.state;
    if (sig.beep) {
      hapticTick();
      void playCountdownBeep();
    }
    if (sig.done) {
      hapticSuccess();
      // Dźwięk „następna seria" — słyszalny też gdy apka jest na wierzchu
      // (samo powiadomienie systemowe gra tylko w tle). Gra w słuchawkach.
      if (soundOn && sig.audible) void playRestDone();
      setFlash(true);
    }
  }, [rest.active, rest.endsAt, now, countdownBeeps, soundOn]);

  // Krótkie opóźnienie, by użytkownik zobaczył „0:00", potem chowamy.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => stopRest(), 800);
    return () => clearTimeout(t);
  }, [flash, stopRest]);

  if (!rest.active) return null;

  const progress = rest.total > 0 ? 1 - remaining / rest.total : 1;

  return (
    <View
      testID="rest-timer"
      style={[styles.wrap, { backgroundColor: flash ? c.primary : c.elevated, borderColor: c.border }]}
    >
      {/* Pasek postępu */}
      <View style={[styles.progressTrack, { backgroundColor: c.surfaceAlt }]}>
        <View style={[styles.progressFill, { backgroundColor: c.primary, width: `${Math.min(100, progress * 100)}%` }]} />
      </View>

      <View style={styles.row}>
        <Pressable
          onPress={() => addRestTime(-15)}
          style={[styles.adjBtn, { backgroundColor: c.surfaceAlt }]}
          hitSlop={6}
        >
          <Text variant="label" weight="800" color={c.text}>
            −15
          </Text>
        </Pressable>

        <View style={styles.center}>
          <Text variant="caption" color={flash ? c.onPrimary : c.textSecondary}>
            {flash ? 'Koniec przerwy' : 'Odpoczynek'}
          </Text>
          <Text variant="title" weight="800" color={flash ? c.onPrimary : c.primary}>
            {formatDuration(remaining)}
          </Text>
        </View>

        <Pressable
          onPress={() => addRestTime(15)}
          style={[styles.adjBtn, { backgroundColor: c.surfaceAlt }]}
          hitSlop={6}
        >
          <Text variant="label" weight="800" color={c.text}>
            +15
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            cancelRestNotification();
            stopRest();
          }}
          style={[styles.skipBtn, { backgroundColor: c.primary }]}
          hitSlop={6}
        >
          <Icon name="play-skip-forward" size={18} color={c.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    bottom: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  progressTrack: {
    height: 4,
    width: '100%',
  },
  progressFill: {
    height: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  adjBtn: {
    width: 48,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
  },
  skipBtn: {
    width: 48,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
