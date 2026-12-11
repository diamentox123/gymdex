// CLI trenera (D-007): zapisuje propozycję serii do suggestions/inbox/; odbiornik sprawdza ją ponownie.
// Kody wyjścia: 0 zapisano, 2 złe dane (nic nie zapisano).
import path from 'node:path';
import { parseArgs } from 'node:util';
import { dataPaths, readJson, writeJsonAtomic, checkSuggestion, newSuggestionId } from './lib.mjs';

function fail(msg) {
  console.error(`suggest: ${msg}`);
  process.exit(2);
}

let opts;
try {
  opts = parseArgs({
    options: {
      exercise: { type: 'string' },
      set: { type: 'string' },
      'weight-kg': { type: 'string' },
      reps: { type: 'string' },
      note: { type: 'string', default: '' },
    },
  }).values;
} catch (err) {
  fail(err.message);
}
if (!opts.exercise || opts['weight-kg'] === undefined || opts.reps === undefined) {
  fail('wymagane: --exercise <liveId> --weight-kg <kg> --reps <n> [--set <setId>] [--note "…"]');
}

const paths = dataPaths();
let live;
try {
  live = readJson(paths.current);
} catch {
  fail('nie da się odczytać live/current.json');
}
const suggestion = {
  id: newSuggestionId(),
  sessionId: live?.sessionId,
  liveId: opts.exercise,
  setId: opts.set ?? null,
  weightKg: opts['weight-kg'].trim() === '' ? NaN : Number(opts['weight-kg']),
  reps: opts.reps.trim() === '' ? NaN : Number(opts.reps),
  note: opts.note,
  createdAt: Date.now(),
};
const reason = checkSuggestion(suggestion, live);
if (reason) fail(reason);

writeJsonAtomic(path.join(paths.inbox, `${suggestion.id}.json`), suggestion);
console.log(`Zapisano propozycję ${suggestion.id}: ${suggestion.liveId} ${suggestion.weightKg} kg × ${suggestion.reps}`);
