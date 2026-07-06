import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  {
    // Build artifacts, deps, coverage and committed demo/benchmark scaffolding
    // are not part of the linted source surface.
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/*.config.js',
      '**/*.config.mjs',
      '**/demo.js',
      '**/demo-*.js',
      '**/benchmark/**',
    ],
  },

  eslint.configs.recommended,
  ...tseslint.configs.recommended,

  // Default language environment for every source file: node + ES2021.
  {
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },
  },

  // Type-only imports must use `import type` (clearer intent + guarantees the
  // import is erased at build time, helping tree-shaking).
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },

  // Legacy plain-JS package (json-scan) source, authored in CommonJS.
  {
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-unused-vars': 'off',
    },
  },

  // Node tooling scripts (.mjs): ESM + node globals.
  {
    files: ['**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },

  // TypeScript test files (jest/vitest). Tests may use `any` and internal casts.
  {
    files: [
      '**/*.spec.ts',
      '**/*.test.ts',
      '**/dist-test/**/*.ts',
      '**/test-helpers/**/*.ts',
      '**/tests/**/*.ts',
    ],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },

  // JavaScript test files (json-scan uses mocha + chai). chai assertions are
  // intentionally expression statements; mocha/chai provide describe/it/expect.
  {
    files: ['**/*.test.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.mocha },
    },
    rules: {
      'no-redeclare': 'off',
      'no-unused-expressions': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // Type-tests assert the public types and intentionally use `any`, `{}`,
  // bare `expectTypeOf(...)` statements and `@ts-expect-error`.
  {
    files: ['type-tests/**/*.test-d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
    },
  },
);
