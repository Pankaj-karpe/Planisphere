import type { GravityPreset } from '@/features/rabbit-hole/stages/GravityStage';
import type { ProcMode } from '@/features/rabbit-hole/stages/proceduralModes';

export type StageSpec =
  | { kind: 'gravity'; preset: GravityPreset }
  | { kind: 'light' }
  | { kind: 'supernova' }
  | { kind: 'proc'; mode: ProcMode };

const proc = (mode: ProcMode): StageSpec => ({ kind: 'proc', mode });
const gravity = (preset: GravityPreset): StageSpec => ({ kind: 'gravity', preset });

/** One interactive visual per concept. */
export const STAGE_FOR: Readonly<Record<string, StageSpec>> = {
  'light-and-spectra': { kind: 'light' },
  'stellar-magnitude': proc('magnitude'),
  gravity: gravity('earth-moon'),
  'binary-systems': proc('binary'),
  'gas-clouds': proc('cloud'),
  'nuclear-fusion': proc('fusion'),
  'star-formation': proc('cloud'),
  protostar: proc('cloud'),
  'main-sequence': proc('hr'),
  'stellar-mass': proc('hr'),
  'hr-diagram': proc('hr'),
  'red-giant': proc('hr'),
  'planetary-nebula': proc('remnant'),
  'electron-degeneracy': proc('whitedwarf'),
  'white-dwarf': proc('whitedwarf'),
  'chandrasekhar-limit': proc('whitedwarf'),
  'massive-stars': proc('hr'),
  supergiant: proc('hr'),
  'iron-core': proc('onion'),
  'core-collapse': proc('onion'),
  supernova: { kind: 'supernova' },
  nucleosynthesis: proc('fusion'),
  'supernova-remnant': { kind: 'supernova' },
  'type-ia-supernova': proc('accretion'),
  'angular-momentum': proc('spin'),
  'neutron-degeneracy': proc('compact'),
  'neutron-star': proc('compact'),
  magnetar: proc('pulsar'),
  pulsar: proc('pulsar'),
  'crab-pulsar': proc('pulsar'),
  'pulsar-timing': proc('pulsar'),
  'millisecond-pulsar': proc('pulsar'),
  'black-hole': proc('accretion'),
  'event-horizon': proc('accretion'),
  'accretion-disk': proc('accretion'),
  'general-relativity': gravity('gr'),
  spacetime: gravity('gr'),
  'gravitational-waves': proc('inspiral'),
  interferometry: proc('interferometer'),
  'binary-merger': proc('inspiral'),
  gw150914: proc('inspiral'),
  gw170817: proc('inspiral'),
};

const ALIAS: Readonly<Record<string, string>> = { light: 'light-and-spectra' };

export function stageFor(slug: string): StageSpec | undefined {
  const key = ALIAS[slug] ?? slug;
  return Object.prototype.hasOwnProperty.call(STAGE_FOR, key) ? STAGE_FOR[key] : undefined;
}