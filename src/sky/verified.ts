// Only fingerprinted, same-origin content may supply a scene or its textures.
export async function verified(
  url: string | undefined,
  integrity: string | undefined,
  signal: AbortSignal,
) {
  if (!url || !integrity) throw new Error('Scene unavailable');
  const response = await fetch(url, {
    mode: 'same-origin',
    redirect: 'error',
    integrity,
    signal,
  });
  if (!response.ok) throw new Error('Scene unavailable');
  return response;
}
