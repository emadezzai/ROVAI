module.exports = {
  root: true,
  env: { browser: true, es2022: true, node: true, webextensions: true },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  ignorePatterns: [
    'dist/',
    'node_modules/',
    '*.config.ts',
    '*.config.js',
    'scripts/',
    'src/background/llm/providers/*.generated.ts',
    'src/shared/providers/*.generated.ts',
  ],
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'error',
    'no-empty': ['error', { allowEmptyCatch: true }],
  },
  overrides: [
    {
      files: ['tests/**/*.{ts,tsx}'],
      rules: {
        '@typescript-eslint/no-explicit-any': 'warn',
      },
    },
    {
      files: ['src/shared/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '**/background/**',
                  '**/content/**',
                  '**/inline/**',
                  '**/sidecar/**',
                  '**/ntp/**',
                  '**/options/**',
                  '**/onboarding/**',
                  '**/overlay/**',
                  '**/pdf/**',
                  '**/voice/**',
                  '**/export/**',
                  '!**/shared/**',
                ],
                message: 'shared/ must not import background, page, or UI modules.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/background/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '**/content/**',
                  '**/inline/**',
                  '**/sidecar/**',
                  '**/ntp/**',
                  '**/options/**',
                  '../onboarding/**',
                  '../../onboarding/**',
                  '**/overlay/**',
                  '**/pdf/**',
                  '../../voice/**',
                  '../../../voice/**',
                  '**/export/**',
                  '!**/shared/**',
                ],
                message: 'background/ must not import page or UI modules.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/content/**/*.{ts,tsx}', 'src/inline/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '**/background/**',
                  '**/sidecar/**',
                  '**/ntp/**',
                  '**/options/**',
                  '**/onboarding/**',
                  '**/overlay/**',
                  '**/pdf/**',
                  '**/voice/**',
                  '**/export/**',
                  '!**/shared/**',
                ],
                message: 'page context must not import background or UI modules.',
              },
            ],
          },
        ],
      },
    },
    {
      files: [
        'src/sidecar/**/*.{ts,tsx}',
        'src/ntp/**/*.{ts,tsx}',
        'src/options/**/*.{ts,tsx}',
        'src/onboarding/**/*.{ts,tsx}',
        'src/overlay/**/*.{ts,tsx}',
        'src/pdf/**/*.{ts,tsx}',
        'src/voice/**/*.{ts,tsx}',
        'src/export/**/*.{ts,tsx}',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: '@anthropic-ai/sdk',
                message: 'Use background LLM gateway IPC instead of calling SDK in UI/content.',
              },
            ],
            patterns: [
              {
                group: ['**/shared/llm/client', '**/shared/llm/stream'],
                message: 'UI context must not import LLM client/stream directly; use background LLM gateway.',
              },
              {
                group: [
                  '**/background/**',
                  '**/content/**',
                  '**/inline/**',
                  '!**/shared/**',
                ],
                message: 'UI context must not import background or page modules.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      },
    },
    {
      files: [
        'src/content/transcript.ts',
        'src/background/agent/loop.ts',
        'src/content/linkedin-study.ts',
        'src/sidecar/components/MessageInput.tsx',
        'src/shared/llm/tools.ts',
        'src/background/capture/ax-snapshot.ts',
        'src/background/tools/browser-act.ts',
      ],
      rules: {
        'max-lines': 'off',
      },
    },
  ],
};
