import path from 'path';
import { defineConfig } from 'vitest/config';

// Tests run in plain Node. Obsidian's runtime library and Dataview are replaced
// by small stubs (see test/stubs); extend the stubs if a test needs more.
export default defineConfig({
  resolve: {
    alias: {
      src: path.resolve(__dirname, 'src'),
      obsidian: path.resolve(__dirname, 'test/stubs/obsidian.ts'),
      'obsidian-dataview': path.resolve(__dirname, 'test/stubs/dataview.ts'),
    },
  },
  test: {
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
  },
});
