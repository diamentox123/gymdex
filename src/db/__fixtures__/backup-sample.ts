/**
 * Mała, syntetyczna kopia w formacie panda-backup.json (v1, te same kolumny
 * co eksport z aplikacji) — do testów importu. Dane właściciela NIE trafiają
 * do repo.
 */
export const SAMPLE_BACKUP = {
  version: 1,
  exportedAt: 1765584000000,
  tables: {
    exercises: [
      { id: 'custom-test-press', name: 'Wyciskanie testowe', body_part: 'chest', equipment: 'barbell', input_type: 'weight_reps', secondary: null, is_custom: 1, notes: null },
    ],
    routines: [{ id: 'r1', name: 'Push A', notes: null, order_index: 0, created_at: 1765584000000 }],
    routine_exercises: [
      { id: 're1', routine_id: 'r1', exercise_id: 'custom-test-press', order_index: 0, rest_seconds: 150, superset_group: null, notes: null },
    ],
    routine_sets: [{ id: 'rs1', routine_exercise_id: 're1', order_index: 0, target_reps: 5, target_weight: 80, set_type: 'normal' }],
    workouts: [
      { id: 'w1', name: 'Push A', started_at: 1765584000000, finished_at: 1765587600000, duration_sec: 3600, notes: null, routine_id: 'r1' },
    ],
    workout_exercises: [
      { id: 'we1', workout_id: 'w1', exercise_id: 'custom-test-press', order_index: 0, rest_seconds: 150, superset_group: null, notes: 'ciężko, ale "dobrze"' },
    ],
    workout_sets: [
      { id: 's1', workout_exercise_id: 'we1', order_index: 0, set_type: 'normal', weight: 80, reps: 5, rpe: 8, rir: null, duration_sec: null, distance_m: null, is_completed: 1, is_pr: 0, completed_at: 1765585000000 },
      { id: 's2', workout_exercise_id: 'we1', order_index: 1, set_type: 'normal', weight: 82.5, reps: 3, rpe: null, rir: null, duration_sec: null, distance_m: null, is_completed: 1, is_pr: 1, completed_at: 1765585300000 },
    ],
    personal_records: [],
    body_measurements: [],
    // Starsza kopia: bez weekly_goal / rest_sound — muszą dostać domyślne wartości.
    settings: [{ id: 'app', unit: 'kg', language: 'pl', theme: 'system', rest_default_sec: 90, rest_auto_start: 1, bar_weight_kg: 20, haptics_enabled: 1 }],
  },
};
