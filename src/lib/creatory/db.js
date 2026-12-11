// Fixture database: a seeded copy of fixtures.js kept in localStorage so changes survive reloads.
// Only api.js should import this file.
import * as seed from './fixtures'

const KEY = 'creatory.db.v1'
const COLLECTIONS = ['brands', 'creators', 'campaigns', 'applications', 'submissions', 'conversations', 'messages']

function fresh() {
  const db = { counter: 100 }
  for (const name of COLLECTIONS) db[name] = structuredClone(seed[name])
  return db
}

let cache = null

export function loadDb() {
  if (cache) return cache
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    cache = raw ? JSON.parse(raw) : fresh()
  } catch {
    cache = fresh()
  }
  return cache
}

export function saveDb() {
  if (cache && typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(cache))
}

export function resetDb() {
  cache = fresh()
  saveDb()
}

export function nextId(prefix) {
  const db = loadDb()
  db.counter += 1
  return `${prefix}_${db.counter}`
}

export const now = () => new Date().toISOString()
