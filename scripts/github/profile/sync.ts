import { createClient, GitHubError } from '../client';
import { publishJson } from '../publish';
import { observeProfile } from './observe';

try {
  const token = process.env.GH_TOKEN;
  const client = createClient(token ? { token } : {});
  const snapshot = await observeProfile(client);
  await publishJson('src/profile/live.json', snapshot);
  console.log('Verified public GitHub profile and all approved project repositories.');
} catch (error) {
  console.error(
    error instanceof GitHubError
      ? error.message
      : 'The GitHub profile refresh did not complete.',
  );
  process.exitCode = 1;
}
