import { trackError, trackEvent } from "./appEvents";
import bookingService from "./bookingService";
import kycService from "./kycService";
import listingService from "./listingService";
import paymentService from "./paymentService";

/**
 * Logs the important money, booking, identity and listing actions as app events
 * ("<event>_ok" / "<event>_failed"), by wrapping the service methods in one place.
 * Only a reference and the outcome are logged: no amounts, card, bank or ID numbers.
 */

const outcome = (result) => {
  if (result && typeof result === "object" && "success" in result && !result.success) return false;
  return true;
};

const refOf = (args, result) => {
  const r = result?.data || result?.body || result || {};
  return (
    r.reference || r.referenceCode || r.bookingRef || r._id || r.id ||
    (typeof args?.[0] === "string" ? args[0] : undefined)
  );
};

function wrap(service, method, event) {
  const original = service?.[method];
  if (typeof original !== "function" || original.__tracked) return;
  const wrapped = async function (...args) {
    try {
      const result = await original.apply(this, args);
      if (outcome(result)) trackEvent(`${event}_ok`, { ref: String(refOf(args, result) || "").slice(0, 60) || undefined });
      else trackError(`${event}_failed`, result?.message || "unsuccessful");
      return result;
    } catch (error) {
      trackError(`${event}_failed`, error);
      throw error;
    }
  };
  wrapped.__tracked = true;
  service[method] = wrapped;
}

let done = false;

export function instrumentServices() {
  if (done) return;
  done = true;
  wrap(paymentService, "initializePayment", "payment_started");
  wrap(paymentService, "verifyPayment", "payment_verified");
  wrap(paymentService, "initializeWithdrawal", "withdrawal_requested");
  wrap(bookingService, "createBooking", "booking_created");
  wrap(bookingService, "verifyPayment", "booking_payment_verified");
  wrap(bookingService, "updateBookingStatus", "booking_status_changed");
  wrap(bookingService, "checkInBooking", "booking_checked_in");
  wrap(bookingService, "confirmCheckout", "booking_checked_out");
  wrap(bookingService, "confirmExtensionPayment", "stay_extension_paid");
  wrap(bookingService, "submitReview", "review_submitted");
  wrap(bookingService, "reportIssue", "issue_reported");
  wrap(kycService, "createDiditSession", "kyc_started");
  wrap(kycService, "koraVerifyNIN", "kyc_nin_checked");
  wrap(kycService, "syncDiditStatus", "kyc_status_synced");
  wrap(listingService, "createListing", "listing_created");
  wrap(listingService, "updateListing", "listing_updated");
}
