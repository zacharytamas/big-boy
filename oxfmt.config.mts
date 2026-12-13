import { defineConfig } from 'oxfmt';
import ultracite from 'ultracite/oxfmt';

export default defineConfig({
  ...ultracite,
  singleQuote: true,
  sortTailwindcss: {
    ...ultracite.sortTailwindcss,
    stylesheet: './src/index.css',
  },
});
