import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Czysta logika domenowa + warstwa danych web (sql.js w Node, bez natywnych modułów).
    include: ['src/lib/**/*.test.ts', 'src/db/**/*.test.ts', 'src/store/**/*.test.ts'],
  },
});
