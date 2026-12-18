// Formatting for widget play counts (Phase 7 card 5). Real numbers only.

// 0 → "0 min", 35 s → "35 s", 4 min, 1 h 5 min.
export function watchTime(ms) {
  const s = Math.round((ms ?? 0) / 1000)
  if (s > 0 && s < 60) return `${s} s`
  const min = Math.round(s / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
}

export const count = (n) => (n ?? 0).toLocaleString()
