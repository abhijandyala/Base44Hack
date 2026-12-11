// Client-side "describe who you want" search for Discover. The fixture API only does substring
// matching, so natural-language queries are tokenised here and creators ranked by how many
// meaningful words they match (topics, places, platforms). "@name" looks up a name or handle.
import { CATEGORIES } from '@/lib/creatory/fixtures'
import { PLATFORM_LABELS } from '@/lib/creatory/format'

const STOPWORDS = new Set(
  'a an and or the of to in on at for with who that which is are be by from about post posts posting make makes making creator creators influencer influencers people person someone want need find me my our we i you video videos content ugc like their they them men women woman man girls guys based living live lives near around film films filming do does'.split(
    ' ',
  ),
)

// Topic words that should land on a category even when the creator never uses the word.
const SYNONYMS = {
  workout: 'fitness',
  workouts: 'fitness',
  gym: 'fitness',
  lifting: 'fitness',
  training: 'fitness',
  exercise: 'fitness',
  yoga: 'fitness',
  running: 'fitness',
  skincare: 'beauty',
  skin: 'beauty',
  makeup: 'beauty',
  grwm: 'beauty',
  cosmetics: 'beauty',
  hair: 'beauty',
  style: 'fashion',
  outfit: 'fashion',
  outfits: 'fashion',
  clothes: 'fashion',
  coffee: 'food',
  cooking: 'food',
  recipe: 'food',
  recipes: 'food',
  baking: 'food',
  drinks: 'food',
  foodie: 'food',
  hiking: 'outdoors',
  camping: 'outdoors',
  trail: 'outdoors',
  nature: 'outdoors',
  trip: 'travel',
  trips: 'travel',
  vacation: 'travel',
  dog: 'pets',
  dogs: 'pets',
  cat: 'pets',
  cats: 'pets',
  pet: 'pets',
  puppy: 'pets',
  money: 'finance',
  budget: 'finance',
  budgeting: 'finance',
  saving: 'finance',
  savings: 'finance',
  investing: 'finance',
  app: 'apps',
  software: 'apps',
  gadgets: 'tech',
  gadget: 'tech',
  camera: 'tech',
  cameras: 'tech',
  games: 'gaming',
  gamer: 'gaming',
  game: 'gaming',
  esports: 'gaming',
  decor: 'home',
  interior: 'home',
  cleaning: 'home',
}

const STATES = {
  texas: 'tx',
  california: 'ca',
  colorado: 'co',
  illinois: 'il',
  oregon: 'or',
  florida: 'fl',
  georgia: 'ga',
  washington: 'wa',
  'new york': 'ny',
  massachusetts: 'ma',
}

const norm = (s) => String(s ?? '').toLowerCase()
const stem = (w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)

export function tokenize(query) {
  let q = norm(query)
  for (const [full, abbr] of Object.entries(STATES)) q = q.replace(full, ` ${abbr} ${full.replace(' ', '')} `)
  return q
    .replace(/[^a-z0-9@&\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w))
}

function haystack(c) {
  const platforms = c.platforms.map((p) => `${p.platform} ${PLATFORM_LABELS[p.platform] ?? ''} ${p.handle}`).join(' ')
  const cats = c.categories.join(' ')
  return norm(`${c.name} ${c.handle} ${c.location} ${cats} ${c.bio} ${platforms} ${c.videos?.map((v) => v.title).join(' ')}`)
}

const CATEGORY_WORDS = new Set(CATEGORIES.map((c) => norm(c).split(/\s|&/)[0]))

// Returns the creators that match, best first. Empty query → the list unchanged.
export function searchCreators(creators, query) {
  const raw = String(query ?? '').trim()
  if (!raw) return creators
  if (raw.startsWith('@')) {
    const term = norm(raw.slice(1))
    if (!term) return creators
    return creators.filter((c) => norm(c.handle).includes(term) || norm(c.name).includes(term) || c.platforms.some((p) => norm(p.handle).includes(term)))
  }
  const tokens = tokenize(raw)
  if (!tokens.length) return creators
  const scored = creators.map((c) => {
    const hay = haystack(c)
    const words = new Set(hay.split(/[^a-z0-9]+/))
    const cats = c.categories.map(norm).join(' ')
    let score = 0
    for (const t of tokens) {
      const s = stem(t)
      const syn = SYNONYMS[t] ?? SYNONYMS[s]
      if (syn && cats.includes(syn)) score += 2
      else if (CATEGORY_WORDS.has(s) && cats.includes(s)) score += 2
      else if (t.length <= 2 ? words.has(t) : hay.includes(s)) score += 1
    }
    return { c, score }
  })
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c)
}
