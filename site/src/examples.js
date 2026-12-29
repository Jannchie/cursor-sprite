const pictures = import.meta.glob('../../docs/examples/*.webp', { eager: true, import: 'default', query: '?url' })
const stills = import.meta.glob('./stills/*.webp', { eager: true, import: 'default', query: '?url' })
const CC = 'CC BY 4.0'

/** Models to try and to download. The two made by others name who made them. */
export const EXAMPLES = [
  { id: 'horned-chimera' },
  { id: 'ginger' },
  { id: 'faputa', by: `DimitriyArts, ${CC}`, from: 'https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b' },
  { id: 'maa', by: `Hasksoft, ${CC}`, from: 'https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664' },
  { id: 'bunbot' },
].map((e) => ({ ...e, file: `/models/${e.id}.json`, picture: pictures[`../../docs/examples/${e.id}.webp`], still: stills[`./stills/${e.id}.webp`] }))
