import { rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

/** The rename stays on the destination filesystem. */
export async function publishJson(destination: string, value: unknown) {
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
      flag: 'wx',
    });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}
