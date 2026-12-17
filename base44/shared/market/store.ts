// Marketplace storage: every marketplace record (brands, creators, campaigns,
// applications, submissions, conversations, messages, videos) is one
// MarketRecord row { collection, record_id, payload: JSON }. loadMarket returns
// the same `db` shape the frontend fixtures use; saveMarket writes back only
// records that changed or are new. Seeds from fixtures when empty, unless the
// caller passes { seed: false } (the live app: demo rows never come back there).

import * as seed from "./fixtures.ts";

export const COLLECTIONS = ["brands", "creators", "campaigns", "applications", "submissions", "conversations", "messages", "videos"];

const entity = (base44) => base44.asServiceRole.entities.MarketRecord;

export async function seedMarket(base44, { reset = false } = {}) {
  const E = entity(base44);
  if (reset) {
    for (const row of await E.list("created_date", 5000)) await E.delete(row.id);
  }
  const rows = [];
  for (const collection of COLLECTIONS) {
    for (const record of seed[collection] ?? []) rows.push({ collection, record_id: record.id, payload: JSON.stringify(record) });
  }
  if (rows.length) await E.bulkCreate(rows);
  return rows.length;
}

export async function loadMarket(base44, { seed = true } = {}) {
  const E = entity(base44);
  let rows = await E.list("created_date", 5000);
  if (rows.length === 0 && seed) {
    await seedMarket(base44);
    rows = await E.list("created_date", 5000);
  }
  const db = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
  const snapshot = new Map();
  for (const row of rows) {
    if (!db[row.collection]) continue;
    if (snapshot.has(`${row.collection}:${row.record_id}`)) continue; // ignore a duplicate seed row
    db[row.collection].push(JSON.parse(row.payload));
    snapshot.set(`${row.collection}:${row.record_id}`, { row_id: row.id, payload: row.payload });
  }
  return { db, snapshot };
}

export async function saveMarket(base44, { db, snapshot }) {
  const E = entity(base44);
  let written = 0;
  for (const collection of COLLECTIONS) {
    for (const record of db[collection]) {
      const payload = JSON.stringify(record);
      const prev = snapshot.get(`${collection}:${record.id}`);
      if (prev && prev.payload === payload) continue;
      if (prev) await E.update(prev.row_id, { payload });
      else await E.create({ collection, record_id: record.id, payload });
      written += 1;
    }
  }
  return written;
}

export const now = () => new Date().toISOString();
export const nextId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
