import { portfolioPreviewPort } from './site-base';
import { startServer } from './static-server';

const server = await startServer(
  'dist',
  portfolioPreviewPort,
  process.env.PORTFOLIO_BASE,
);
console.log(`Serving static files at ${server.url}`);
