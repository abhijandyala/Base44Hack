// Creator attributes (Phase 4): the fixed key list from CreatorProfile, with labels
// and choices for screens. Server rules live in base44/shared/v1/creator-profile.ts.
export const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55+']
export const TOP_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']
export const BODY_SHAPES = ['slim', 'athletic', 'average', 'curvy', 'broad', 'plus']
export const SKIN_TONES = ['fair', 'light', 'medium', 'tan', 'brown', 'deep']
export const HAIR_TYPES = ['straight', 'wavy', 'curly', 'coily']
export const SHOE_SIZES = Array.from({ length: 25 }, (_, i) => String(4 + i / 2))

export const ATTRIBUTE_LABELS = {
  height_cm: 'Height',
  top_size: 'Top size',
  bottom_size: 'Bottom size',
  shoe_size_us: 'Shoe size (US)',
  body_shape: 'Build',
  skin_tone: 'Skin tone',
  hair_type: 'Hair',
  use_case: 'How you use things',
  size_owned: 'Size they own',
  months_owned: 'Months owned',
}

// Who-can-answer rules in the posting builder.
export const MATCH_ATTRIBUTES = ['height_cm', 'top_size', 'bottom_size', 'shoe_size_us', 'body_shape', 'skin_tone', 'hair_type', 'size_owned', 'months_owned']

export const VISIBILITY = [
  { value: 'public', label: 'Public' },
  { value: 'brands_applied', label: 'Brands I apply to' },
  { value: 'hidden', label: 'Hidden' },
]
export const BODY_KEYS = new Set(['height_cm', 'top_size', 'bottom_size', 'shoe_size_us', 'body_shape', 'skin_tone', 'hair_type'])
export const defaultVisibility = (key) => (BODY_KEYS.has(key) ? 'brands_applied' : 'public')

export const cmToFtIn = (cm) => {
  const inches = Math.round(Number(cm) / 2.54)
  return { ft: Math.floor(inches / 12), inch: inches % 12 }
}
export const ftInToCm = (ft, inch) => Math.round((Number(ft) * 12 + Number(inch)) * 2.54)
export const heightLabel = (cm) => {
  const { ft, inch } = cmToFtIn(cm)
  return `${ft}'${inch}"`
}
export const attributeValue = (key, value) => (key === 'height_cm' ? heightLabel(value) : value)
