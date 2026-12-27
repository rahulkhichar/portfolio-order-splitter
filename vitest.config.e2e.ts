import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Read when AppModule is imported. createApp() sets the real partners.
    env: { PARTNERS: '[]' },
  },
});
