const refreshWindowMs = 36 * 60 * 60 * 1_000;
const clockSkewMs = 5 * 60 * 1_000;

/** Daily acquisition admits a short clock skew and requires a recent observation. */
export function freshObservation(observedAt: string, now: number) {
  const age = now - Date.parse(observedAt);
  return age >= -clockSkewMs && age <= refreshWindowMs;
}
