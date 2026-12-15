# Order Tracker

A phone-friendly React app that stores orders in a Google Sheet. No Google Cloud project or OAuth: a small Google Apps Script attached to your sheet acts as the API.

## 1. Set up the Google Sheet backend (5 minutes)

1. Create a new Google Sheet (any name).
2. **Extensions → Apps Script**. Delete the starter code and paste in `apps-script/Code.gs`.
3. Change `SECRET` at the top to a long random string. Remember it.
4. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Authorize when prompted, then copy the **Web App URL** (ends in `/exec`).

The script creates three tabs automatically on first use: `Customers` (one row per person), `Orders` (one row per order, linked to a customer by `customerId`, with the customer's name copied in for easy reading in the sheet) and `Options` (the dropdown choices, see below).

> **Upgrading from the first version?** The old single `Orders` tab has a different layout. Delete it (or rename it, e.g. `Orders old`) before using this version so a fresh one is created.

> Whenever you edit `Code.gs` later, use **Deploy → Manage deployments → Edit → New version** so the URL keeps working.

## 2. Run the app

```bash
npm install
npm run dev        # prints a Network URL you can open on your phone (same Wi-Fi)
```

Open the app, go to **Settings**, paste the Web App URL and secret, tap **Test connection**.

Optional: copy `.env.example` to `.env` to pre-fill those values at build time.

## 3. Put it on your phone for real

```bash
npm run build
```

Upload the `dist/` folder to any static host (Netlify Drop, Cloudflare Pages, GitHub Pages; `base: './'` is already set). Open the URL on your phone and use **Share → Add to Home Screen** for an app-like icon.

## Adding fields later

Edit `CUSTOMER_FIELDS` or `ORDER_FIELDS` in `src/fields.js`. Each entry becomes a form input and a column on the matching sheet tab. The Apps Script adds any missing column header automatically the first time an order with that field is saved. Old rows simply stay blank for the new column.

Fields you can use: `text`, `tel`, `number`, `money`, `select` (with `options`), `textarea`, `date`.

## Dropdown options

Every `select` field (How paid, Where the sale came from, and any you add) keeps its choices on the `Options` tab: one column per field, with the field key as the header and one choice per row. The `options` list in `src/fields.js` is only used once, to fill an empty column the first time the app connects.

After that the sheet is the source of truth. Edit, delete or reorder choices right in the `Options` tab and the app picks them up on the next refresh. Every dropdown ends with **Other (add new)…**; whatever you type there is saved to that field's column and shows up in the dropdown on the next order form (case-insensitive duplicates are ignored).

## Security note

Anyone with the Web App URL *and* the secret can read/write your sheet. The secret is typed on each device and stored in that browser's local storage only. If you ever need to rotate it, change `SECRET` in Apps Script, deploy a new version, and update Settings. Don't commit a `.env` with real values.
