import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // host: true — игру можно открыть с телефона в той же Wi-Fi сети по адресу компьютера.
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
});
