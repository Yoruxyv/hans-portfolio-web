import { fileURLToPath } from 'node:url';
import { createClient, GitHubError } from './github/client';
import { publishSnapshot } from './github/publish';
import { synchronize } from './github/synchronize';

const destination = fileURLToPath(
  new URL('../src/contributions/live.json', import.meta.url),
);

try {
  const client = createClient(
    process.env.GH_TOKEN ? { token: process.env.GH_TOKEN } : {},
  );
  const snapshot = await publishSnapshot(destination, async () => synchronize(client));
  console.log(
    `GitHub refresh verified. Wrote ${snapshot.repositories.length} qualifying repositories.`,
  );
} catch (error) {
  console.error(
    error instanceof GitHubError
      ? error.message
      : 'Contribution refresh failed validation or could not write its snapshot.',
  );
  process.exitCode = 1;
}
