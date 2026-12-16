// Brand wallet (Phase 8 card 2): top-ups and the wallet view. Railway's ledger holds the
// money; these helpers check input, pick where Stripe Checkout sends the brand back, and
// turn Railway's errors into ours.
import { RailwayCallError } from "../railway.ts";
import { ApiError } from "../response.ts";
import { LIVE_APP_ID } from "./demo-world.ts";
import { appUrlFrom } from "./notify.ts";

export const MIN_TOPUP_CENTS = 5000; // $50, same as Railway
export const MAX_TOPUP_CENTS = 1_000_000; // $10,000 per top-up
export const METHODS = ["ach", "card", "test"];

export function topupInput(data, req) {
  const field_errors = [];
  if (!METHODS.includes(data.method)) field_errors.push({ field: "method", message: "method must be ach, card or test" });
  if (!Number.isSafeInteger(data.amount_cents) || data.amount_cents < MIN_TOPUP_CENTS || data.amount_cents > MAX_TOPUP_CENTS) {
    field_errors.push({ field: "amount_cents", message: `amount must be $${MIN_TOPUP_CENTS / 100} to $${(MAX_TOPUP_CENTS / 100).toLocaleString("en-US")}` });
  }
  if (field_errors.length) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  // Test money: never on the live app, and never when the app can't be told.
  if (data.method === "test") {
    const appId = req?.headers?.get?.("Base44-App-Id") ?? null;
    if (!appId || appId === LIVE_APP_ID) throw new ApiError("forbidden", "Test money isn't available on the live app.", { reason: "test_money_live" });
  }
  return { amount_cents: data.amount_cents, method: data.method };
}

// Where Stripe Checkout returns the brand: this app's wallet page, on the site they came
// from when that's a base44.app site or localhost, else the app's own site.
export function walletReturnUrl(req) {
  return siteReturnUrl(req, "/brand/wallet");
}

// The site the caller came from (a base44.app site or localhost), else the app's own.
export function siteReturnUrl(req, path) {
  for (const header of ["origin", "referer"]) {
    try {
      const url = new URL(req?.headers?.get?.(header) ?? "");
      const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
      if ((url.protocol === "https:" && url.hostname.endsWith(".base44.app")) || local) return `${url.origin}${path}`;
    } catch {
      // not a URL
    }
  }
  return `${appUrlFrom(req)}${path}`;
}

export function railwayMoneyError(error, fn) {
  if (error instanceof RailwayCallError) {
    if (error.code === "invalid_input") return new ApiError("invalid_input", "That top-up isn't valid.", { reason: error.reason ?? undefined });
    if (error.code === "invalid_state") {
      const message = error.reason === "test_money_off"
        ? "Test money is off because Stripe is connected."
        : error.reason === "stripe_not_connected"
          ? "Bank and card top-ups open once Stripe is connected."
          : error.reason === "topups_paused"
            ? "Creatory has paused adding money for now. Try again later."
            : "That can't be done right now.";
      return new ApiError("invalid_state", message, { reason: error.reason ?? undefined });
    }
    console.warn(`${fn}: Railway answered ${error.status}`, error.reason ?? "");
    return new ApiError("temporary_failure", "Payments aren't available right now. Try again.", { reason: error.reason ?? "railway_error" });
  }
  if (error instanceof Error && error.message.endsWith("is not set")) {
    return new ApiError("temporary_failure", "Payments aren't set up here yet.", { reason: "railway_not_connected" });
  }
  return error;
}
