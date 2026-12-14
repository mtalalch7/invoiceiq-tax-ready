# InvoiceIQ tasks

- [x] Add phone camera and desktop multi-file bill uploads with storage, extraction, retry and upgrade handling.
- [x] Add a Review page for bills and transactions with editable fields and original files.
- [x] Reject marks records rejected without deleting them; Approve sets bills to unpaid and transactions to confirmed.
- [x] Verify upload/review flows and run focused tests.
- [x] Records page with filters, mark paid and Excel download.
- [x] Settings: Plan (test-mode upgrades + usage), Team (invite accountant/tax filer, remove), Delete my data; owner-only with "Only the owner can see this" for others.
- [x] Admin page at /admin for users in admins (accounts, AI runs, cost, failed runs).
- [x] Upload shows the reading service's own message for 401/402/422 without Retry; generic message + Retry only for other errors.
- [x] Home by account type: business (due soon, needs review, month spend, reads, 14-day cash check) and student (runway to allowance, budget by category, goals, repeating payments).
- [x] Insights page from real data only (monthly spend by category filter, top payees, income by source); upload prompt when empty.
- [x] Ask panel on Home and Insights via same-origin /api/ask → n8n /webhook/ask.
- [x] Tax pack page (owner, tax filer): tax year picker, readiness checklist, Excel for the year, filer note via /api/tax-pack → n8n W4 (preview, edit, send), invite tax filer.
- [x] Settings > Bank emails (Student/Pro): private address + Copy, 3-step Gmail guide, Gmail confirmation link as a button (code otherwise), bank accounts list.
- [x] Statements page: 12-month (Jul–Jun) grid per bank account (Received / Locked / Missing), upload a statement PDF → statements bucket → /api/extract-bill kind "statement".
