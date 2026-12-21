import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 20000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ||
        'postgresql://change_desk_app:change_desk_app_local_pw@localhost:5432/change_desk_test?schema=public',
      JWT_SECRET: 'test-secret-for-automated-suite-min-32-chars!!'
    }
  }
});
