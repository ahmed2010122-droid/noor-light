# حسابات الشغل
Accounts for a small services and contracting business in Saudi Arabia: projects, invoices, purchases, stock, debts, expenses, attendance and pay.

- `src/chart.js` the chart of accounts a new book starts with. `src/core.js` the books (double entry, whole halalas; posted lines are never edited, only reversed). `src/worker.js` sign-in and storage: one SQLite Durable Object on Cloudflare. `public/app.js` everyday screens, `public/books.js` the accountant's screens; no build step.
- `npm test` checks the books. `npm run dev` runs it here. `npm run deploy` publishes it.
- Invoices carry the five-field QR code of ZATCA phase one. They are **not** connected to the Fatoora platform (phase two).
- The first person to open a new copy creates the owner's account, so open it straight after publishing.
