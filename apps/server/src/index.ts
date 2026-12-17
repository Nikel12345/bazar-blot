import { startServer } from './server';

const port = Number(process.env.PORT ?? 8091);
const host = process.env.HOST ?? '127.0.0.1';

startServer({ port, host }).then(() => console.log(`Сервер Блота: ws://${host}:${port}/ws`));
