import { startServer } from './static-server';

const server = await startServer('dist', 4173, process.env.PORTFOLIO_BASE ?? '/');
console.log(`Serving static files at ${server.url}`);
