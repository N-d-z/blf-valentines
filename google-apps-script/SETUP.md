# Connect the forms to a Google Sheet

Every registration and partner enquiry:
- lands as a row in your Google Sheet (tabs: **Registrations** and **Partner enquiries**),
- emails you a short notification,
- sends the guest a "You're registered" email with the next steps (and the Paystack link, once set).

Registration closes by itself when the seat limit (`CAPACITY`) is reached, or when the gala starts.

## Settings at the top of Code.gs
| Setting | What it does |
|---|---|
| `NOTIFY_EMAIL` | Your email, for notifications |
| `CAPACITY` | Seat limit. A single uses 1 seat, a couple 2. `0` = no limit |
| `PAYMENT_LINK_SINGLE` / `PAYMENT_LINK_COUPLE` | Paystack payment page links, added to guest emails |
| `SEND_CONFIRMATION` | `true` to email each guest |

## Updating the script (keeps the same link)
1. In the Sheet: **Extensions → Apps Script**.
2. Select everything in `Code.gs`, delete it, paste the new `Code.gs`.
3. Fill in the settings above (your email goes back in, pasting resets it).
4. Save.
5. **Deploy → Manage deployments → pencil icon → Version: New version → Deploy.**
   Use this, not "New deployment", so the website's link stays the same.
6. Open the `/exec` link in a browser. It says whether registration is open and how many seats are left.

## First-time setup (already done)
1. Go to **sheets.new**, then **Extensions → Apps Script**, paste `Code.gs`, set your email, save.
2. Choose **authorize** in the function dropdown and click **Run**. On "Google hasn't verified this app",
   click **Advanced → Go to (project name) → Allow**.
3. **Deploy → New deployment → Web app**. Execute as **Me**, who has access **Anyone**. Copy the `/exec` URL.
4. Put that URL in `assets/js/config.js` as `formEndpoint`.

## Managing guests in the Sheet
- New registrations arrive with Status **"Registered, awaiting payment"**. Change it to "Paid" as payments come in.
- Set Status to **"Cancelled"** for someone who drops out or never pays: their seats are freed and the
  website reopens registration if it had closed.
- You get an email when the last seat is taken.

## Good to know
- Emails are sent from the Google account that owns the Sheet, with the sender name "BLFF Valentine's Gala".
- A free Gmail account can send about 100 emails a day from a script. Each registration uses two
  (your notification and the guest's email), so roughly 50 registrations a day.
- Clicking **Run** with `doPost` selected shows "Missing or invalid fields". That's expected: `doPost` is
  only meant to be called by the website.
