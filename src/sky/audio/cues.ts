import type { Discovery } from '@/sky/night/night-field';
import { byId } from '@/shared/by-id';

export type Moment =
  | Exclude<Discovery, 'wind-kite' | 'wandering-planet'>
  | 'flight'
  | 'cover'
  | 'next'
  | 'back'
  | 'spiral'
  | 'release'
  | 'kitten'
  | 'koi';
export type Player = (
  moment: Moment | 'ambient' | 'mute' | 'stop',
  visit?: AbortSignal,
) => void;

export let cue: Player | undefined;
export const listen = byId('listen');
export const preference = {
  name: listen?.dataset.preference ?? '',
  fallback: true,
};

export function install(play?: Player) {
  cue = play;
}
