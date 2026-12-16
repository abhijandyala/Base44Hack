// Creator money model for the home page.
// There are no payout records yet, so money is derived from each job's rate and its videos:
//   approved  = videos the brand approved
//   inReview  = videos waiting on the brand
//   toFilm    = videos still owed on active jobs (expected money)
// A monthly rate is split evenly across the job's videos so every video has a dollar value.

const DAY = 86_400_000

export function videosOwed(campaign) {
  return (campaign?.deliverables ?? []).reduce((n, d) => n + (d.count || 0), 0)
}

export function valuePerVideo(campaign) {
  const rate = campaign?.rate
  if (!rate?.amount) return 0
  if (rate.unit === 'month') return rate.amount / Math.max(1, videosOwed(campaign))
  return rate.amount
}

// One row per job the creator is on (accepted) or applied to.
export function jobLedger(dash) {
  const subsByCampaign = new Map()
  for (const s of dash.submissions ?? []) {
    if (!subsByCampaign.has(s.campaign_id)) subsByCampaign.set(s.campaign_id, [])
    subsByCampaign.get(s.campaign_id).push(s)
  }
  return (dash.applications ?? [])
    .filter((a) => a.campaign && (a.status === 'accepted' || a.status === 'applied'))
    .map((app) => {
      const c = app.campaign
      const subs = subsByCampaign.get(c.id) ?? []
      const per = valuePerVideo(c)
      const total = videosOwed(c)
      const approved = subs.filter((s) => s.status === 'approved')
      const inReview = subs.filter((s) => s.status === 'in_review')
      const changes = subs.filter((s) => s.status === 'changes_requested')
      const toFilm = app.status === 'accepted' ? Math.max(0, total - approved.length - inReview.length) : 0
      let stage = 'applied'
      if (app.status === 'accepted') {
        if (inReview.length) stage = 'review'
        else if (toFilm > 0 || changes.length) stage = 'filming'
        else stage = 'approved'
      }
      return { app, campaign: c, subs, per, total, approved, inReview, changes, toFilm, stage }
    })
}

export function moneySummary(ledger) {
  const sum = (fn) => ledger.reduce((n, j) => n + fn(j), 0)
  const approved = sum((j) => j.approved.length * j.per)
  const inReview = sum((j) => j.inReview.length * j.per)
  const toFilm = sum((j) => j.toFilm * j.per)
  return { approved, inReview, toFilm, coming: inReview + toFilm, total: approved + inReview + toFilm }
}

// Points for the chart. Each point is cumulative money by that day/week:
// solid part = approved + in review (already filmed), dashed part = adds the videos still to film,
// spread from tomorrow onwards (one every 3 days per job, never past the job's end date).
export function moneySeries(ledger, range = '2w', now = new Date()) {
  const daily = range === '2w'
  const step = daily ? DAY : 7 * DAY
  const back = daily ? 7 : 8
  const ahead = daily ? 6 : 4
  const start0 = startOfDay(now).getTime()
  const bucketOf = (t) => Math.floor((startOfDay(new Date(t)).getTime() - start0) / step)

  const events = []
  for (const j of ledger) {
    for (const s of j.approved) events.push({ i: bucketOf(s.created_at), filmed: j.per, approved: j.per })
    for (const s of j.inReview) events.push({ i: bucketOf(s.created_at), filmed: j.per, approved: 0 })
    const end = j.campaign.ends_at ? new Date(j.campaign.ends_at).getTime() : Infinity
    for (let k = 0; k < j.toFilm; k++) {
      const t = Math.min(start0 + (1 + k * 3) * DAY, end)
      events.push({ i: Math.max(1, bucketOf(t)), expected: j.per })
    }
  }

  const points = []
  for (let i = -back; i <= ahead; i++) {
    const upTo = events.filter((e) => e.i <= i)
    const filmed = upTo.reduce((n, e) => n + (e.filmed || 0), 0)
    const approved = upTo.reduce((n, e) => n + (e.approved || 0), 0)
    const expected = filmed + upTo.reduce((n, e) => n + (e.expected || 0), 0)
    const date = new Date(start0 + i * step)
    points.push({ i, date, future: i > 0, today: i === 0, approved, filmed, value: i > 0 ? expected : filmed })
  }
  return points
}

function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function money(n, { cents = false } = {}) {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })
}
