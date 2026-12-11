import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { handle } from "../../shared/response.ts";
import { productView } from "../../shared/views.ts";

// Admin-only and idempotent. Ensures the demo retailer, makes the calling admin
// its staff, and upserts the two demo products (matched on product_key +
// variant_key). Safe to run again, e.g. against prod data after publishing.
//
// The product details are demo placeholders: edit DEMO_PRODUCTS to match the
// real bag and setup that gets filmed, then run seed_demo again.
const DEMO_RETAILER = { name: "Demo Gear Co", slug: "demo-gear-co", is_demo: true };

const DEMO_PRODUCTS = [
  {
    product_key: "atlas-field-camera-backpack",
    variant_key: "22l-standard-insert",
    display_name: "Atlas Field Camera Backpack 22L, standard insert",
    setup_notes:
      "The tested setup: a full-frame mirrorless body with a 24-70mm f/2.8 zoom attached, lens pointing down in the centre bay, " +
      "top divider folded up, two small primes in the side bays.",
  },
  {
    product_key: "atlas-field-camera-backpack",
    variant_key: "18l-compact-insert",
    display_name: "Atlas Field Camera Backpack 18L, compact insert",
    setup_notes:
      "Smaller 18L body with the compact insert. No setup has been filmed for this variant yet.",
  },
];

export default handle(async ({ req }) => {
  const caller = requireAdmin(await getCaller(req));
  const db = caller.base44.asServiceRole.entities;

  let [retailer] = await db.Retailer.filter({ slug: DEMO_RETAILER.slug });
  const created_retailer = retailer === undefined;
  if (created_retailer) {
    retailer = await db.Retailer.create(DEMO_RETAILER);
  }

  let [staff_member] = await db.StaffMember.filter({ user_email: caller.email, retailer_id: retailer.id });
  const created_staff = staff_member === undefined;
  if (created_staff) {
    staff_member = await db.StaffMember.create({ user_email: caller.email, retailer_id: retailer.id });
  }

  const products = [];
  const product_changes = [];
  for (const seed of DEMO_PRODUCTS) {
    const wanted = { ...seed, retailer_id: retailer.id, is_active: true, is_demo: true };
    const [existing] = await db.Product.filter({
      retailer_id: retailer.id,
      product_key: seed.product_key,
      variant_key: seed.variant_key,
    });
    if (existing === undefined) {
      products.push(await db.Product.create(wanted));
      product_changes.push("created");
    } else if (Object.keys(wanted).some((key) => existing[key] !== wanted[key])) {
      products.push(await db.Product.update(existing.id, wanted));
      product_changes.push("updated");
    } else {
      products.push(existing);
      product_changes.push("unchanged");
    }
  }

  return {
    retailer: { id: retailer.id, name: retailer.name, slug: retailer.slug, is_demo: retailer.is_demo },
    staff_member: { id: staff_member.id, user_email: staff_member.user_email, retailer_id: staff_member.retailer_id },
    products: products.map(productView),
    changes: { retailer: created_retailer ? "created" : "unchanged", staff_member: created_staff ? "created" : "unchanged", products: product_changes },
  };
});
