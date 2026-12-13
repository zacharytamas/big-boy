import { defineConfig } from 'oxlint';
import core from 'ultracite/oxlint/core';
import react from 'ultracite/oxlint/react';
import vitest from 'ultracite/oxlint/vitest';

export default defineConfig({
  env: core.env,
  extends: [core, react, vitest],
  ignorePatterns: core.ignorePatterns,
  overrides: [
    {
      files: ['src/components/rail-window.tsx'],
      rules: {
        // The expanded panorama needs keyboard focus for horizontal scrolling.
        'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: ['section'] }],
      },
    },
  ],
  rules: {
    'no-useless-assignment': 'error',
    'typescript/no-require-imports': 'error',
  },
});
