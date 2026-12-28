/** Catalog / solar-system object slug -> Rabbit Hole concepts that explain it. */
const MAP: Readonly<Record<string, readonly string[]>> = {
  m1: ['crab-pulsar', 'supernova-remnant', 'supernova'],
  m42: ['star-formation', 'gas-clouds', 'protostar'],
  m57: ['planetary-nebula', 'white-dwarf'],
  betelgeuse: ['supergiant', 'massive-stars'],
  sirius: ['main-sequence', 'binary-systems', 'white-dwarf'],
  sun: ['nuclear-fusion', 'main-sequence'],
  earth: ['gravity'],
  moon: ['gravity'],
};

export function conceptsForObject(slug: string): readonly string[] {
  return Object.prototype.hasOwnProperty.call(MAP, slug) ? (MAP[slug] ?? []) : [];
}