# Derby Receipts

Standalone Next.js app for the Derby Receipts product.

This app currently includes:

- Auth.js Google sign-in
- Prisma + Neon database setup
- mobile-first receipts UI
- admin project mapping UI
- receipts lifecycle API routes
- Dropbox / Google Sheets integration routes
- expense-code routing into the petty-cash sheet

## Development

Install dependencies and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Required env

Start from `.env.example`.

Important values:

- `DATABASE_URL`
- `AUTH_SECRET`
- `AUTH_GOOGLE_ID`
- `AUTH_GOOGLE_SECRET`
- `RECEIPTS_SECRETS_KEY`

Optional provider fallbacks:

- `DROPBOX_ACCESS_TOKEN` or refresh-token-based Dropbox envs
- `GOOGLE_SHEETS_ACCESS_TOKEN` or refresh-token-based Google Sheets envs

## Current scope

This app now supports the end-to-end Derby Receipts workflow in the web app:

- sign in
- select project
- upload and process receipt
- review extracted data
- select expense code
- save into Dropbox
- write into the mapped Google Sheets petty-cash form

The next milestone is a small internal web-based testing round before native
iOS implementation begins.
