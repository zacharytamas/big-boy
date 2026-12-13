import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig({
  files: ['src/**/*.{ts,tsx}'],
  ignores: ['**/*.typegen.ts'],
  extends: [
    js.configs.recommended,
    tseslint.configs.recommended,
    hooks.configs.flat.recommended,
  ],
});
