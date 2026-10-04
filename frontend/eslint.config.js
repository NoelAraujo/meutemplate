import svelte from 'eslint-plugin-svelte';
import noPublicCssModule from './eslint/no-public-css-module.js';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'vendor/**'] },
  ...svelte.configs.base,
  {
    files: ['**/*.{js,mjs,cjs,svelte}'],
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
    rules: {
      'no-inner-declarations': 'off',
      'no-self-assign': 'off',
      'svelte/comment-directive': 'off',
      'svelte/system': 'off',
    },
  },
];
