import { defineConfig } from '@neon/config/v1';

export default defineConfig({
  // Postgres is always present
  buckets: {
    uploads: {}, // private by default → AWS_* env vars
  },
});
