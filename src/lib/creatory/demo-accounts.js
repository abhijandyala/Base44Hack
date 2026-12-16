// Demo accounts (localhost demo mode) map onto seeded marketplace records.
// Kept in its own module so demo.js and session.jsx can both import it without a cycle.
export const DEMO_ACCOUNTS = {
  brand: { id: 'user_demo_brand', name: 'Demo Brand Owner', email: 'demo-brand@creatory.app', role: 'brand', brand_id: 'brand_trailhead', creator_id: null, onboarded: true, method: 'demo', has_brand: true, has_creator: false },
  creator: { id: 'user_demo_creator', name: 'Maya Torres', email: 'demo-creator@creatory.app', role: 'creator', brand_id: null, creator_id: 'creator_maya', onboarded: true, method: 'demo', has_brand: false, has_creator: true },
}
