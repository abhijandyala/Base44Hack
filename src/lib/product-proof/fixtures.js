// Fixture data for the shared contract. Field names match the PRD contract verbatim
// so the backend teammate can seed the same IDs. Everything here is synthetic demo data.

export const DEMO_REWARD_CENTS = 1500

export const PRODUCTS = [
  {
    id: 'product_trailhead_20l_gen2',
    display_name: 'Trailhead 20L Camera Bag (Gen 2)',
    product_key: 'trailhead-20l',
    variant_key: 'gen-2',
    setup_notes: 'Gen 2 has a movable center divider with three slots. Model label is sewn inside the top lid.',
  },
  {
    id: 'product_trailhead_20l_gen1',
    display_name: 'Trailhead 20L Camera Bag (Gen 1)',
    product_key: 'trailhead-20l',
    variant_key: 'gen-1',
    setup_notes: 'Gen 1 has fixed dividers. Model label is on the back panel.',
  },
]

// Rows the "Load sample batch" action imports. Mirrors the handoff gate:
// five compatible questions, one duplicate source record, one unknown model, one different variant.
export const SAMPLE_ROWS = [
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'support_email', source_record_id: 'sample-001',
    question_text: 'Will a full-frame mirrorless body fit with a 24-70mm f/2.8 still attached?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'product_qa', source_record_id: 'sample-002',
    question_text: 'Can I store my camera with the zoom lens on, or do I have to take it off?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'live_chat', source_record_id: 'sample-003',
    question_text: 'Does the 20L fit an A7-size body plus a standard zoom if I move the dividers?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'product_qa', source_record_id: 'sample-004',
    question_text: 'Is there room for a body with lens attached and the hood reversed?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'support_email', source_record_id: 'sample-005',
    question_text: 'How do I set the dividers so my camera fits ready to shoot?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-2', source: 'support_email', source_record_id: 'sample-001',
    question_text: 'Will a full-frame mirrorless body fit with a 24-70mm f/2.8 still attached?',
  },
  {
    product_key: 'summit-pack-30', variant_key: '', source: 'live_chat', source_record_id: 'sample-007',
    question_text: 'Does the 30L version fit a drone and a camera?',
  },
  {
    product_key: 'trailhead-20l', variant_key: 'gen-1', source: 'product_qa', source_record_id: 'sample-008',
    question_text: 'Does the older Gen 1 fit a body with a 24-70 attached?',
  },
]

// What Oasis returns for the Gen 2 sample questions (fixture stand-in for the live model).
export const SAMPLE_GROUP_DRAFT = {
  representative_question: 'Will a full-frame mirrorless body fit in the Trailhead 20L Gen 2 with a 24-70mm f/2.8 attached?',
  review_reason: 'Five shoppers asked the same fit question: body plus standard zoom, ready to shoot. One short clip of the divider adjustment answers all of them.',
  brief: [
    'Film 10 to 20 seconds in one take:',
    '1. Show the model label inside the top lid (Gen 2).',
    '2. Slide the center divider to the widest slot.',
    '3. Place the body with the 24-70mm f/2.8 attached, hood reversed.',
    '4. Close the lid so we can see whether it zips without strain.',
  ].join('\n'),
  setup: 'Trailhead 20L Camera Bag, Gen 2. Full-frame mirrorless body with a 24-70mm f/2.8 attached, lens hood reversed. Center divider in the widest slot.',
}

export const PUBLIC_VIDEO_DESCRIPTION =
  'The owner opens a Trailhead 20L Gen 2, shows the model label, slides the center divider to the widest slot, places a full-frame body with a 24-70mm f/2.8 attached, and closes the lid.'
