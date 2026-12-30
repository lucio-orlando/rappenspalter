import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['**/dist', '**/node_modules', '**/generated', '.data', '**/test-results', '**/coverage', '**/playwright-report'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'error',
    },
  },
  { files: ['scripts/**', 'site/*.mjs'], languageOptions: { globals: globals.node }, rules: { 'no-console': 'off' } },
  { files: ['scripts/screens.mjs'], languageOptions: { globals: globals.browser } },
  {
    // The core never looks at a clock, a database, or a framework.
    files: ['packages/core/src/**'],
    rules: {
      'no-restricted-globals': ['error', 'Date', 'process', 'fetch', 'window'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Pass a seed in.' }],
    },
  },
  {
    // Reading transactions for display goes through LedgerReader and nowhere else.
    files: ['apps/api/src/**'],
    ignores: ['apps/api/src/ledger/ledger.reader.ts', 'apps/api/src/ledger/ledger.writer.ts', 'apps/api/src/ledger/relink.ts', 'apps/api/src/imports/import.service.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.property.name=/^(transaction|split)$/][property.name=/^(find|count|aggregate|groupBy)/]",
          message: 'Read transactions through LedgerReader. It knows who may see what.',
        },
      ],
    },
  },
  // Response bodies in api tests are checked by the assertions themselves.
  { files: ['apps/api/test/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  {
    files: ['apps/web/public/**', 'site/page.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['apps/web/src/**'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': hooks },
    rules: { ...hooks.configs.recommended.rules },
  },
)
