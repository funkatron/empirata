import tseslint from 'typescript-eslint';

export default tseslint.config(
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': 'error',
      'no-debugger': 'error',
      'eqeqeq': ['error', 'always'],
    },
    ignores: ['dist/', 'scripts/', 'smoke/', 'tests/'],
  },
  {
    // Interface text lives in the message catalogs (src/i18n/en/*.ts), never inline in interface code.
    // Developer-only text (diagnostics, internal errors) is marked with an eslint-disable comment and a reason.
    files: ['src/ui/**/*.ts', 'src/multiplayer/multiplayer-match-page.ts'],
    rules: {
      'no-restricted-syntax': ['error',
        {
          selector: "Literal[value=/^[A-Z][a-z’']*( [A-Za-z’',]+)+[.!?:]?$/]",
          message: 'Interface text goes in the message catalog: use t() from src/ui/text.ts (docs/LOCALIZATION.md).',
        },
        {
          selector: 'TemplateElement[value.raw=/[A-Za-z’]{2,},? [a-z’]{2,} [a-z’]{2,}/]',
          message: 'Interface text goes in the message catalog: use t() from src/ui/text.ts (docs/LOCALIZATION.md).',
        },
      ],
    },
  },
);
