import svelte from 'eslint-plugin-svelte';
import tseslint from 'typescript-eslint';
import noPublicCssModule from './eslint/no-public-css-module.js';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'vendor/**'] },
  ...svelte.configs.base,
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['**/*.{ts,mts,cts,svelte.ts,svelte.js}'],
  })),
  {
    files: ['**/*.{ts,mts,cts,svelte.ts,svelte.js}'],
    // Existing migration files use these types at dynamic JS/Svelte boundaries.
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      // Parâmetros mantidos por compatibilidade de API usam prefixo `_`.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,svelte,svelte.ts,svelte.js}'],
    plugins: {
      artbook: {
        rules: {
          'no-public-css-module': noPublicCssModule,
        },
      },
    },
    rules: {
      'artbook/no-public-css-module': 'error',
    },
  },
  {
    files: ['**/*.svelte'],
    // `<script lang="ts">`: sem isto o parser lê TypeScript como JavaScript.
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      'no-inner-declarations': 'off',
      'no-self-assign': 'off',
      'svelte/comment-directive': 'off',
      'svelte/system': 'off',
    },
  },
];
