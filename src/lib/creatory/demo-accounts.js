// Demo accounts (localhost demo mode) map onto seeded marketplace records.
// Kept in its own module so demo.js and session.jsx can both import it without a cycle.
export const DEMO_ACCOUNTS = {
  brand: { id: 'user_demo_brand', name: 'Demo Brand Owner', email: 'demo-brand@creatory.app', role: 'brand', brand_id: 'brand_trailhead', creator_id: null, onboarded: true, method: 'demo', has_brand: true, has_creator: false },
  creator: { id: 'user_demo_creator', name: 'Maya Torres', email: 'demo-creator@creatory.app', role: 'creator', brand_id: null, creator_id: 'creator_maya', onboarded: true, method: 'demo', has_brand: false, has_creator: true },
}

// Sample inbox rows for the demo accounts (localhost demo mode only).
const ago = (hours) => new Date(Date.now() - hours * 3600_000).toISOString()
export const DEMO_NOTIFICATIONS = {
  brand: [
    { id: 'demo_n1', event: 'submission_ready', title: 'Maya answered "Does the camera bag fit a 16-inch laptop?"', body: 'Her video passed the checks and is ready for you to pick.', link: '/brand/submissions', read_at: null, created_date: ago(2) },
    { id: 'demo_n2', event: 'new_message', title: 'New message from Leo', body: 'Is the green or the black version better to film?', link: '/brand/messages', read_at: null, created_date: ago(5) },
    { id: 'demo_n3', event: 'welcome', title: 'Trailhead Gear is on Creatory', body: 'Next: add a product and post the question shoppers ask most.', link: '/brand', read_at: ago(70), created_date: ago(72) },
  ],
  creator: [
    { id: 'demo_n4', event: 'submission_approved', title: 'Lumen Skin approved your video', body: '$100 is on its way.', link: '/creator/jobs', read_at: null, created_date: ago(1) },
    { id: 'demo_n5', event: 'new_message', title: 'New message from Trailhead Gear', body: 'Could you show the side pocket up close?', link: '/creator/messages', read_at: null, created_date: ago(9) },
    { id: 'demo_n6', event: 'welcome', title: 'Your creator profile is live', body: 'Next: tell us what you own so matching jobs find you.', link: '/creator', read_at: ago(90), created_date: ago(96) },
  ],
}
