import { startServer } from './server';

const port = Number(process.env.PORT ?? 8091);
const host = process.env.HOST ?? '127.0.0.1';
const database = process.env.DB_FILE ?? 'blot.db';
const stateFile = process.env.STATE_FILE;
// Тестовый вход вместо настоящих сервисов — везде, кроме боевого сервера.
const testLogin = process.env.NODE_ENV !== 'production';

startServer({ port, host, database, stateFile, testLogin }).then((server) => {
  console.log(`Сервер Блота: ws://${host}:${port}/ws${testLogin ? ' (тестовый вход включён)' : ''}`);
  // systemctl restart и stop присылают SIGTERM: сохраняем столы в снимок и выходим.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => server.close().then(() => process.exit(0)));
  }
});
