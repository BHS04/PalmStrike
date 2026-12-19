import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    hmr: false,
  },
  build: {
    chunkSizeWarningLimit: 8500,
    rolldownOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});
