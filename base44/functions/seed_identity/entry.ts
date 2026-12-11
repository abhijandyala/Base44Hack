import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { handle } from "../../shared/response.ts";

// Admin-only, idempotent: ensures the demo retailer exists and makes the calling
// admin its staff. Safe to run again (e.g. after publishing, against prod data).
const DEMO_RETAILER = { name: "Demo Gear Co", slug: "demo-gear-co", is_demo: true };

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

  return {
    retailer: { id: retailer.id, name: retailer.name, slug: retailer.slug, is_demo: retailer.is_demo },
    staff_member: { id: staff_member.id, user_email: staff_member.user_email, retailer_id: staff_member.retailer_id },
    created: { retailer: created_retailer, staff_member: created_staff },
  };
});
