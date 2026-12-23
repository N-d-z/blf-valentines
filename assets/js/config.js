/* =========================================================
   Site settings — edit these, no other file needs changing.
   ========================================================= */
window.BLF_CONFIG = {
  // When the gala starts (Lagos time, UTC+01:00). Drives the countdown,
  // and registration closes automatically at this time.
  eventStart: "2027-02-14T16:00:00+01:00",

  // Where registrations and partner enquiries are sent: the Google Sheet web app URL
  // from google-apps-script/SETUP.md. The seat limit is set in that script (CAPACITY).
  // Leave empty ("") to run in demo mode: nothing is saved anywhere except the visitor's own browser.
  formEndpoint: "https://script.google.com/macros/s/AKfycbwSfUnZNTEcan8-UExiNy1ALKM63QuDARqo4ApTZzdlU8V1zKoGO54NsJQanayNZ8RA/exec",

  // Paystack payment pages, shown as a "Pay now" button after registering.
  paymentLinks: {
    single: "https://paystack.shop/pay/blff-singles",
    couple: "https://paystack.shop/pay/blff-couples"
  },

  // Show "Only N seats left" once this many seats or fewer remain.
  showSeatsLeftBelow: 30,

  // Social links for the footer. Leave "" to hide a link.
  socials: {
    instagram: "",
    facebook: "",
    youtube: "",
    whatsapp: ""
  }
};
