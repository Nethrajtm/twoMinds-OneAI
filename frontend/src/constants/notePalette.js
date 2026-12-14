/**
 * Curated stationery colour options stored as standard hex strings in MongoDB.
 */
export const NOTE_COLOURS = [
  {
    value: '#FFFFFF',
    label: 'Ivory Paper',
    surface: '#FDFCF8',
    border: '#E4DFD4',
    chipBg: '#EFECE4',
    chipText: '#565047',
  },
  {
    value: '#FFF2CC',
    label: 'Sunlit Butter',
    surface: '#FFF4D4',
    border: '#E7D69A',
    chipBg: '#F4E4AE',
    chipText: '#5E4B14',
  },
  {
    value: '#E6F0EA',
    label: 'Sage Wash',
    surface: '#EAF3ED',
    border: '#C5DACD',
    chipBg: '#D6E7DC',
    chipText: '#214A39',
  },
  {
    value: '#E8F0F8',
    label: 'Mist Blue',
    surface: '#EBF2F9',
    border: '#C6D7E8',
    chipBg: '#D8E5F2',
    chipText: '#23405C',
  },
  {
    value: '#FCE8E4',
    label: 'Clay Blush',
    surface: '#FCECE8',
    border: '#ECC7BE',
    chipBg: '#F4D7D0',
    chipText: '#6B2C20',
  },
  {
    value: '#EFEAF6',
    label: 'Soft Plum',
    surface: '#F2EEF8',
    border: '#D7CBE8',
    chipBg: '#E3DAF0',
    chipText: '#463263',
  },
];

export const DEFAULT_NOTE_COLOUR = '#FFFFFF';

export const PRESET_COLLECTIONS = ['Personal', 'College', 'Work'];

export const SUGGESTED_TAGS = ['Personal', 'College', 'Work', 'Ideas', 'Important'];

/**
 * Resolves surface, border, and tag chip styles for any note colour string
 * returned by the backend (supporting both preset palette values and custom hexes).
 */
export const getColourTokens = (colour = DEFAULT_NOTE_COLOUR) => {
  const normalized = (colour || DEFAULT_NOTE_COLOUR).trim().toUpperCase();
  const preset = NOTE_COLOURS.find((item) => item.value.toUpperCase() === normalized);

  if (preset) {
    return preset;
  }

  return {
    value: colour,
    label: 'Custom',
    surface: colour,
    border: `color-mix(in srgb, ${colour} 82%, #1e1b18 18%)`,
    chipBg: `color-mix(in srgb, ${colour} 86%, #1e1b18 14%)`,
    chipText: '#2e2923',
  };
};
