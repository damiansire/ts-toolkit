import { defineConfig } from 'vitest/config';

/**
 * Base config compartida para los paquetes del monorepo que usan vitest
 * (no todos: varios paquetes usan jest, ver CLAUDE.md). Cada paquete vitest
 * la extiende con mergeConfig y solo declara lo específico (p. ej. include).
 */
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
  },
});
