import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    // Встроенная в Node база SQLite (профили на сервере) до Node 22.13 включается флагом.
    execArgv: ['--experimental-sqlite', '--disable-warning=ExperimentalWarning'],
  },
});
