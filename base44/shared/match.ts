// Question matching for the public lookup. Deliberately simple and strict:
// an answer is offered only when the shopper's question uses the same
// vocabulary as the questions the clip was commissioned for, and mentions no
// gear the clip didn't test. Anything else is "untested", never a guess.

const STOPWORDS = new Set(
  ("a an and are as at be but by can could do does did for from has have how i if in into is it its my me mine of on or " +
    "our please should so still than that the their them then there these this those to too up was we will with would you your " +
    "any some just really actually also about want wanted wondering question hi hello thanks thank").split(" "),
);

// Same word in different forms counts once: lowercase, "24-70mm" -> "24-70",
// "f/2.8" -> "f2.8", trailing plural "s" dropped from plain words.
export function tokens(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/f\/(\d)/g, "f$1")
    .replace(/(\d)\s*mm\b/g, "$1")
    .replace(/[^a-z0-9.\-\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => IRREGULAR[t] ?? (/^[a-z]{4,}s$/.test(t) ? t.slice(0, -1) : t));
}

const IRREGULAR = { lenses: "lens", boxes: "box", glasses: "glass" };

// Gear that changes whether something fits: zoom ranges (24-70, 70-200), apertures
// (f2.8, f1.4), focal lengths (85, 135) and bag sizes (22l, 30l). Camera model
// names (a7, r6) are not gear here: the clip tested a body class, not a brand.
const GEAR = [/^\d{1,3}-\d{1,3}$/, /^f\d+(\.\d+)?$/, /^\d{2,3}$/, /^\d{1,3}l$/];
export const gearTokens = (list) => list.filter((t) => GEAR.some((re) => re.test(t)));

// How well a question is covered by a group: the share of the question's words
// that appear in the group's vocabulary (its member questions, representative
// question, setup and the product name).
export function coverage(queryTokens, vocabulary) {
  if (queryTokens.length === 0) return 0;
  const hits = queryTokens.filter((t) => vocabulary.has(t)).length;
  return hits / queryTokens.length;
}

export const MIN_CONTENT_TOKENS = 2;
export const MATCH_THRESHOLD = 0.5;

// Decides one lookup against the published answers of one exact product variant.
// candidates: [{ answer, vocabulary: Set<string> }]
// Returns { status: "matched", answer } | { status: "needs_details" | "untested", reason }.
export function decide(question_text, setup_details, candidates) {
  const q = tokens(question_text);
  const extra = tokens(setup_details);
  if (q.length < MIN_CONTENT_TOKENS) return { status: "needs_details", reason: "question_too_vague" };
  if (candidates.length === 0) return { status: "untested", reason: "variant_not_tested" };

  let best = null;
  for (const c of candidates) {
    const score = coverage(q, c.vocabulary);
    if (best === null || score > best.score) best = { ...c, score };
  }
  if (best.score < MATCH_THRESHOLD) return { status: "untested", reason: "question_not_tested", score: best.score };

  // Gear the clip didn't show (a 70-200 lens, an f1.4 prime) means the setup is unverified.
  const untestedGear = gearTokens([...q, ...extra]).filter((t) => !best.vocabulary.has(t));
  if (untestedGear.length > 0) return { status: "untested", reason: "setup_not_tested", untested_gear: untestedGear, score: best.score };

  return { status: "matched", answer: best.answer, score: best.score };
}
