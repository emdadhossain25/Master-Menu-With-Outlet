import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the React app runs on :5173 and the API on :4000.
// The proxy forwards every /api/... call from the browser to the API,
// so the frontend can always call relative URLs like "/api/outlets".
// In production VITE_API_URL points to the deployed API instead.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
