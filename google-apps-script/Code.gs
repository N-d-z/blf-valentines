/**
 * BLFF Valentine's Gala — registrations and partner enquiries.
 *
 * Paste this whole file into Extensions → Apps Script of your Google Sheet.
 * Setup steps are in SETUP.md next to this file.
 */

// 1. Your email. You get a short notification for every registration and enquiry.
const NOTIFY_EMAIL = 'you@example.com';

// 2. Seat limit. Registration closes automatically once this many seats are taken.
//    A single uses 1 seat, a couple uses 2. Set to 0 for no limit.
const CAPACITY = 400;

// 3. Paystack payment links (leave '' until you have them).
//    When set, they go into each guest's registration email.
const PAYMENT_LINK_SINGLE = 'https://paystack.shop/pay/blff-singles';
const PAYMENT_LINK_COUPLE = 'https://paystack.shop/pay/blff-couples';

// 4. Send each guest a registration email? (true or false)
const SEND_CONFIRMATION = true;

// 5. Shown as the sender name on emails from this script.
const SENDER_NAME = "BLFF Valentine's Gala";

const EVENT = {
  name: "Love, Faith & Real Life: The Valentine's Gala",
  date: 'Sunday, 14 February 2027',
  time: '4:00 PM',
  start: new Date('2027-02-14T16:00:00+01:00'), // registration closes at this moment
  venue: 'Golden Tulip La Kings, Port Harcourt',
  dress: 'Native formal or English formal',
  priceSingle: '₦35,000 per person',
  priceCouple: '₦70,000 per couple',
  site: 'https://blff-valentines.vercel.app'
};

const REG_SHEET = 'Registrations';
const PARTNER_SHEET = 'Partner enquiries';
const REG_HEADERS = ['Submitted', 'Name', 'Email', 'Phone / WhatsApp', 'Attending as', "Partner's name", 'Dietary / table notes', 'Consent', 'Status'];
const PARTNER_HEADERS = ['Submitted', 'Name', 'Organisation', 'Email', 'Phone / WhatsApp', 'How they would like to partner', 'Status'];
const TYPES = ['Single', 'Married Couple', 'Engaged'];
const NEW_STATUS = 'Registered, awaiting payment';

/* ---------- Web app entry points ---------- */

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = parse_(e);
    if (d.company) return json_({ ok: true }); // spam trap filled in: ignore quietly
    if (d.formType === 'partner') savePartner_(d);
    else saveRegistration_(d);
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/** The website calls this to ask how many seats are left. */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const st = status_();
  if (p.callback && /^[A-Za-z_$][\w$]{0,60}$/.test(p.callback)) {
    return ContentService.createTextOutput(p.callback + '(' + JSON.stringify(st) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(
    'BLFF registration form is connected and working. ' +
    (st.open ? 'Registration is open' + (st.remaining === null ? '.' : ', ' + st.remaining + ' of ' + st.capacity + ' seats left.') : 'Registration is closed.')
  );
}

/** Run this once from the editor so Google asks for permission to use your Sheet and email. */
function authorize() {
  SpreadsheetApp.getActiveSpreadsheet();
  MailApp.getRemainingDailyQuota();
  sheet_(REG_SHEET, REG_HEADERS);
  sheet_(PARTNER_SHEET, PARTNER_HEADERS);
  console.log('All set. ' + JSON.stringify(status_()) + ' Emails left today: ' + MailApp.getRemainingDailyQuota());
}

/* ---------- Seats ---------- */

/** Seats taken = every registration row not marked "Cancelled" (single 1, couple 2). */
function seatsTaken_() {
  const sh = sheet_(REG_SHEET, REG_HEADERS);
  const n = sh.getLastRow() - 1;
  if (n <= 0) return 0;
  return sh.getRange(2, 1, n, REG_HEADERS.length).getValues().reduce(function (sum, r) {
    if (String(r[8]).trim().toLowerCase() === 'cancelled') return sum;
    if (!r[1]) return sum;
    return sum + (r[4] === 'Single' ? 1 : 2);
  }, 0);
}

function status_() {
  const taken = seatsTaken_();
  const limited = CAPACITY > 0;
  const remaining = limited ? Math.max(0, CAPACITY - taken) : null;
  if (new Date() >= EVENT.start) return { open: false, reason: 'ended', remaining: remaining, capacity: limited ? CAPACITY : null };
  if (limited && remaining <= 0) return { open: false, reason: 'full', remaining: 0, capacity: CAPACITY };
  return { open: true, remaining: remaining, capacity: limited ? CAPACITY : null };
}

/* ---------- Saving ---------- */

function saveRegistration_(d) {
  const name = clean_(d.name, 120);
  const email = clean_(d.email, 160);
  const phone = clean_(d.phone, 40);
  const type = clean_(d.type, 30);
  if (name.length < 2 || !isEmail_(email) || phone.replace(/\D/g, '').length < 7 || TYPES.indexOf(type) === -1) {
    throw new Error('Missing or invalid fields');
  }
  const seats = type === 'Single' ? 1 : 2;
  const st = status_();
  if (!st.open) throw new Error('Registration is closed');
  if (st.remaining !== null && st.remaining < seats) throw new Error('Not enough seats left');

  const partner = type === 'Single' ? '' : clean_(d.partner, 120);
  const notes = clean_(d.notes, 1000);

  sheet_(REG_SHEET, REG_HEADERS).appendRow([now_(), safe_(name), email, safe_(phone), type, safe_(partner), safe_(notes), d.consent === 'Yes' ? 'Yes' : 'No', NEW_STATUS]);
  const taken = seatsTaken_();
  const left = CAPACITY > 0 ? Math.max(0, CAPACITY - taken) : null;

  if (SEND_CONFIRMATION && quota_() >= 1) sendGuestEmail_(name, email, type, partner);
  if (quota_() >= 1) {
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: 'New registration: ' + name + ' (' + type + ')',
      name: SENDER_NAME,
      body: [
        'Name: ' + name,
        'Email: ' + email,
        'Phone / WhatsApp: ' + phone,
        'Attending as: ' + type + (partner ? ' with ' + partner : ''),
        notes ? 'Notes: ' + notes : null,
        '',
        'Seats taken: ' + taken + (CAPACITY > 0 ? ' of ' + CAPACITY + ' (' + left + ' left)' : ''),
        'Open the sheet: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
      ].filter(function (l) { return l !== null; }).join('\n')
    });
  }
  if (left === 0 && quota_() >= 1) {
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: 'BLFF Valentine\'s Gala is full: registration has closed',
      name: SENDER_NAME,
      body: 'All ' + CAPACITY + ' seats are taken, so the website has stopped accepting registrations.\n\n' +
        'To reopen it, raise CAPACITY in the script (then Deploy → Manage deployments → New version), ' +
        'or mark unpaid registrations as "Cancelled" in the Status column to free their seats.'
    });
  }
}

function savePartner_(d) {
  const name = clean_(d.name, 120);
  const email = clean_(d.email, 160);
  const phone = clean_(d.phone, 40);
  if (name.length < 2 || !isEmail_(email) || phone.replace(/\D/g, '').length < 7) {
    throw new Error('Missing or invalid fields');
  }
  const org = clean_(d.organisation, 160);
  const message = clean_(d.message, 2000);

  sheet_(PARTNER_SHEET, PARTNER_HEADERS).appendRow([now_(), safe_(name), safe_(org), email, safe_(phone), safe_(message), 'New']);

  if (quota_() >= 1) {
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: 'New partner enquiry: ' + name + (org ? ' (' + org + ')' : ''),
      name: SENDER_NAME,
      replyTo: email,
      body: [
        'Name: ' + name,
        'Organisation: ' + (org || '-'),
        'Email: ' + email,
        'Phone / WhatsApp: ' + phone,
        'Message: ' + (message || '-'),
        '',
        'Reply to this email to answer them directly.'
      ].join('\n')
    });
  }
  if (SEND_CONFIRMATION && quota_() >= 1) {
    MailApp.sendEmail({
      to: email,
      subject: 'Thank you for your interest in partnering with BLFF',
      name: SENDER_NAME,
      replyTo: NOTIFY_EMAIL,
      htmlBody: wrap_(
        '<p>Dear ' + esc_(first_(name)) + ',</p>' +
        '<p>Thank you for your interest in supporting <b>' + esc_(EVENT.name) + '</b> on ' + esc_(EVENT.date) + '. ' +
        'A member of the BLFF (Body Life for Families) team will be in touch soon.</p>' +
        '<p>With gratitude,<br>The BLFF family</p>'
      )
    });
  }
}

function sendGuestEmail_(name, email, type, partner) {
  const single = type === 'Single';
  const pass = single ? 'a Singles Pass (' + EVENT.priceSingle + ')' : 'a Couples Pass (' + EVENT.priceCouple + ')' + (partner ? ' for you and ' + first_(partner) : '');
  const link = single ? PAYMENT_LINK_SINGLE : PAYMENT_LINK_COUPLE;
  const payStep = link
    ? '<li>Pay securely with Paystack to confirm your seat: <a href="' + esc_(link) + '" style="color:#641E32;font-weight:bold">pay here</a>.</li>'
    : '<li>We\'ll send your Paystack payment link by email and WhatsApp shortly.</li>';
  MailApp.sendEmail({
    to: email,
    subject: "You're registered: BLFF Valentine's Gala",
    name: SENDER_NAME,
    replyTo: NOTIFY_EMAIL,
    htmlBody: wrap_(
      '<p>Dear ' + esc_(first_(name)) + ',</p>' +
      '<p>Thank you for registering for <b>' + esc_(EVENT.name) + '</b>. We\'ve noted ' + esc_(pass) + '.</p>' +
      '<table style="margin:18px 0;border-collapse:collapse;font-size:15px">' +
        row_('When', EVENT.date + ', ' + EVENT.time) +
        row_('Where', EVENT.venue) +
        row_('Dress code', EVENT.dress) +
      '</table>' +
      '<p style="margin-bottom:6px"><b>What happens next</b></p>' +
      '<ol style="margin-top:0;padding-left:20px;line-height:1.6">' +
        payStep +
        '<li>Please pay with this same email address, so we can match your payment. Payment confirms your seat.</li>' +
        '<li>Your confirmation and event details follow after payment.</li>' +
      '</ol>' +
      '<p>With love,<br>The BLFF family</p>'
    )
  });
}

/* ---------- Helpers ---------- */

function parse_(e) {
  if (e && e.postData && e.postData.contents) {
    try { return JSON.parse(e.postData.contents); } catch (err) { /* fall through to form fields */ }
  }
  return (e && e.parameter) || {};
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#F3E9DA');
    sh.setFrozenRows(1);
  }
  return sh;
}

function clean_(v, max) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max); }
// Stop a value like "=SUM(...)" being run as a spreadsheet formula
function safe_(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function isEmail_(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
function first_(v) { return String(v).split(/\s+/)[0]; }
function esc_(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function now_() { return Utilities.formatDate(new Date(), 'Africa/Lagos', 'yyyy-MM-dd HH:mm'); }
function quota_() { return MailApp.getRemainingDailyQuota(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function row_(k, v) {
  return '<tr><td style="padding:4px 16px 4px 0;color:#7a6a63">' + esc_(k) + '</td><td style="padding:4px 0;color:#30231F"><b>' + esc_(v) + '</b></td></tr>';
}
function wrap_(inner) {
  return '<div style="font-family:Georgia,serif;background:#F7F1E8;padding:28px 16px">' +
    '<div style="max-width:560px;margin:0 auto;background:#FBF7F1;border:1px solid #D6B77A;border-radius:14px;overflow:hidden">' +
      '<div style="background:#641E32;color:#EBD7AC;padding:18px 24px;font-size:20px;font-style:italic">BLFF Valentine\'s Gala 2027</div>' +
      '<div style="padding:22px 24px;color:#30231F;font-size:16px;line-height:1.6">' + inner + '</div>' +
      '<div style="padding:14px 24px;border-top:1px solid #EFE6D8;font-size:13px;color:#7a6a63">' +
        '<a href="' + EVENT.site + '" style="color:#641E32">' + EVENT.site.replace('https://', '') + '</a></div>' +
    '</div></div>';
}
