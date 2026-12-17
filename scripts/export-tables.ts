// Read-only export of every Base44 table (Phase 10 card 3, docs/build/ops-design.md §5).
// Run it before every live `entities push`, and keep the output: a push can drop a table
// (docs/build/staging.md, the User table), and this is the copy to put it back from.
//
// From app/, naming the app you want to copy (live or staging) every time:
//   cat scripts/export-tables.ts | npx -y base44@latest --app-id <app id> exec --privileged > ~/creatory-tables-$(date +%Y%m%d-%H%M).jsonl
//
// It only reads: page by page with the SDK's cursor (500 rows a read, so ties in
// created_date and rows added or deleted mid-run never skip a row), at most 120 reads a
// minute so it stays under Base44's 140-reads-a-minute limit, and a throttled read (429 or
// 503) waits 61 s and is tried once more. Output, one JSON object per line:
//   { "table": "Brand", "row": { ...the record } }        every row
//   { "table": "Brand", "rows": 12, "reads": 1 }           after each table
//   { "table": "Brand", "error": "...", "rows": 3 }        a table that couldn't be read whole
//   { "summary": { tables, rows, reads, failed: [...], started_at, finished_at } }   last line
// A table that fails doesn't stop the others; the summary lists it, a line on stderr names
// it, and the script exits 1: a nonzero exit means the copy is incomplete, so don't push.
// The list below must
// match app/base44/entities (services/railway/test/deno/base44-ops-check.ts checks it).

const TABLES = [
  "Answer", "AnswerStatDaily", "AuditLog", "Block", "Brand", "BrandMember", "BrandProduct",
  "BrandQuestion", "Conversation", "CreatorProfile", "Evidence", "EvidenceUpload", "FilmTask",
  "ImportBatch", "LegalAcceptance", "MarketRecord", "Message", "Notification", "OasisOutreach", "OasisRequest",
  "OasisSettings", "OperationLog", "Ownership", "Posting", "Product", "PublishedAnswer",
  "Question", "QuestionGroup", "Report", "Retailer", "ShopperContact", "StaffMember",
  "StateEvent", "Submission", "Suspension", "User",
];
const READS_PER_MINUTE = 120;
const PAGE_SIZE = 500;
const MAX_PAGES = 2000; // 1,000,000 rows a table: a stop in case paging never ends
const THROTTLE_WAIT_MS = 61_000;
const GAP_MS = Math.ceil(60_000 / READS_PER_MINUTE);

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
let lastReadAt = -Infinity;
let reads = 0;

const statusOf = (e: any) => e?.status ?? e?.response?.status ?? e?.statusCode ?? null;
const errorText = (e: any) => String(e?.message ?? e ?? "error").slice(0, 200);

// One paced read: never sooner than GAP_MS after the last one.
async function paced(read: () => Promise<any>) {
  const wait = lastReadAt + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastReadAt = Date.now();
  reads++;
  return await read();
}

// A throttled read (429 or 503) waits 61 s and is tried once more.
async function readOnce(table: string, read: () => Promise<any>) {
  try {
    return await paced(read);
  } catch (e) {
    const status = statusOf(e);
    if (status !== 429 && status !== 503) throw e;
    console.error(`throttled on ${table} (${status}), waiting 61 s`);
    await sleep(THROTTLE_WAIT_MS);
    return await paced(read);
  }
}

const isPage = (p: any) => p && typeof p === "object" && !Array.isArray(p) && Array.isArray(p.items);

// Every row of one table, page by page. Cursor paging first: the cursor carries where the
// last page ended, so rows that share a created_date, or rows added or deleted while this
// runs, never shift a page. An SDK too old for cursors answers the options call with a
// plain list; then pages are read with skip, sorted by id (unique, so the pages are stable).
async function readTable(table: string, emit: (row: any) => boolean) {
  const entity = base44.entities[table];
  if (!entity) throw new Error("this app has no such table");
  // Base44's built-in User table refuses the options form ("use the app users endpoints",
  // seen on live 2026-12-17) but answers the plain list, so it goes straight to skip paging.
  let page: any = table === "User" ? [] : await readOnce(table, () => entity.list({ sort: "created_date", limit: PAGE_SIZE }));
  if (isPage(page)) {
    for (let n = 1; ; n++) {
      let fresh = 0;
      for (const row of page.items) if (emit(row)) fresh++;
      const cursor = page.next_cursor;
      if (!cursor) break;
      if (n >= MAX_PAGES) throw new Error(`stopped after ${MAX_PAGES} pages`);
      if (fresh === 0) throw new Error("paging returned the same rows again");
      page = await readOnce(table, () => entity.list({ cursor, limit: PAGE_SIZE }));
      if (!isPage(page)) throw new Error("a cursor read didn't return a page");
    }
    return;
  }
  if (!Array.isArray(page)) throw new Error("the read didn't return a list");
  for (let n = 0; ; n++) {
    if (n >= MAX_PAGES) throw new Error(`stopped after ${MAX_PAGES} pages`);
    const rows = await readOnce(table, () => entity.list("id", PAGE_SIZE, n * PAGE_SIZE));
    if (!Array.isArray(rows)) throw new Error("the read didn't return a list");
    let fresh = 0;
    for (const row of rows) if (emit(row)) fresh++;
    if (rows.length < PAGE_SIZE) break;
    if (fresh === 0) throw new Error("paging returned the same rows again");
  }
}

const startedAt = new Date(Date.now()).toISOString();
const failed: string[] = [];
let total = 0;
for (const table of TABLES) {
  const seen = new Set();
  const before = reads;
  // Prints each record once, even if a page repeats one; false when it was already printed.
  const emit = (row: any) => {
    const id = row?.id ?? JSON.stringify(row);
    if (seen.has(id)) return false;
    seen.add(id);
    console.log(JSON.stringify({ table, row }));
    return true;
  };
  try {
    await readTable(table, emit);
    console.log(JSON.stringify({ table, rows: seen.size, reads: reads - before }));
  } catch (e) {
    failed.push(table);
    console.log(JSON.stringify({ table, error: errorText(e), rows: seen.size }));
  }
  total += seen.size;
}
console.log(JSON.stringify({ summary: { tables: TABLES.length, rows: total, reads, failed, started_at: startedAt, finished_at: new Date(Date.now()).toISOString() } }));
// An incomplete copy must not pass for a backup: exit 1, so `export && entities push` stops.
if (failed.length) {
  console.error(`EXPORT INCOMPLETE: ${failed.join(", ")} could not be read whole. Do not push; run it again.`);
  Deno.exit(1);
}
