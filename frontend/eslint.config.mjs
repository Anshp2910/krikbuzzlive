import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      // The codebase uses `any` in a few legacy spots; keep it visible but not
      // build-breaking so lint can gate on real errors only.
      '@typescript-eslint/no-explicit-any': 'warn',
      // Unused imports/vars are reported as errors so dead code stays out.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'react/no-unescaped-entities': 'off',
    },
  },
  {
    ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts'],
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value="frontend-anshp2910s-projects.vercel.app"]',
          message:
            'Do not add the broken Vercel alias frontend-anshp2910s-projects.vercel.app to frontend code.',
        },
      ],
    },
  },
];

export default config;
