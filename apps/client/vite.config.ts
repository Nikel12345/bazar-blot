import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Сетевая игра: соединение /ws уходит на сервер из apps/server (npm run server).
const proxy = { '/ws': { target: 'ws://127.0.0.1:8091', ws: true } };

export default defineConfig({
  plugins: [react()],
  // host: true — игру можно открыть с телефона в той же Wi-Fi сети по адресу компьютера.
  server: { host: true, port: 5173, proxy },
  preview: { host: true, port: 4173, proxy },
});
