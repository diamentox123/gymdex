// Pomocnicze dla node --test coach/ (klucz testowy, nie prawdziwy).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createCoachServer, HOST } from './server.mjs';
import { dataPaths, normalizeKey, sha256Hex } from './lib.mjs';

export const TEST_KEY = 'TEST-0000-1111-2222-3333-4444-5555';
export const ORIGIN = 'https://diamentox123.github.io';
export const COACH_DIR = fileURLToPath(new URL('.', import.meta.url));

export function tmpDataDir() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'panda-coach-test-'));
  return { parent, paths: dataPaths(path.join(parent, 'data')) };
}

export async function startServer({ tsLogin = null, now } = {}) {
  const { parent, paths } = tmpDataDir();
  const config = { keySha256: sha256Hex(normalizeKey(TEST_KEY)), port: 0, origin: ORIGIN, tsLogin };
  const server = createCoachServer(config, { paths, now, quiet: true });
  server.listen(0, HOST);
  await once(server, 'listening');
  const base = `http://${HOST}:${server.address().port}`;
  const api = (p, { method = 'GET', body, headers = {}, key = TEST_KEY } = {}) => fetch(base + p, {
    method,
    headers: {
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const close = async () => {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
    fs.rmSync(parent, { recursive: true, force: true });
  };
  return { server, base, api, paths, parent, close };
}

export function snapshot(over = {}) {
  return {
    v: 1, sessionId: 'w_abc123', rev: 1, status: 'active', name: 'Push A',
    startedAt: Date.UTC(2026, 11, 11, 17, 0), sentAt: Date.UTC(2026, 11, 11, 17, 5), notes: '',
    exercises: [
      {
        liveId: 'le_1', exerciseId: 'wyciskanie-sztanga', name: 'Wyciskanie', inputType: 'weight_reps',
        restSeconds: 120, notes: '',
        sets: [
          { setId: 'ls_1', type: 'normal', weightKg: 40, reps: 8, rpe: 8, rir: null, durationSec: null, distanceM: null, done: true, prev: '40 × 8' },
          { setId: 'ls_2', type: 'normal', weightKg: null, reps: null, rpe: null, rir: null, durationSec: null, distanceM: null, done: false, prev: null },
        ],
      },
      { liveId: 'le_2', exerciseId: 'przysiad', name: 'Przysiad', inputType: 'weight_reps', restSeconds: null, sets: [] },
    ],
    ...over,
  };
}

/** Uruchamia CLI z coach/ na katalogu danych testu. */
export function runCli(script, args, paths, timeout = 10_000) {
  return spawnSync(process.execPath, [path.join(COACH_DIR, script), ...args], {
    env: { ...process.env, PANDA_COACH_DIR: paths.dir }, encoding: 'utf8', timeout,
  });
}
