# Civil Hospital Management System — Express.js + React (TypeScript)

Full-stack replacement for the reference Laravel application (`C:\xampp\htdocs\laravel_setup`), preserving the NiceAdmin visual shell, Civil Hospital branding, Hindi/Devanagari transliteration, OPD/IPD workflows, printable slips, reports, and role-based access control while fixing the identified Laravel defects.

> **Important**: The original Laravel project at `C:\xampp\htdocs\laravel_setup` is never modified or overwritten by this application.

## Repository Layout

- `shared/` — Shared TypeScript types, constants (exact Laravel options), relation prefix parser/formatter, Asia/Kolkata time helpers, and Zod validation schemas.
- `server/` — Express.js + TypeScript API with Sequelize (`mysql`/`mariadb` primary, `sqlite` for local tests), HttpOnly JWT cookies, CSRF double-submit verification, atomic `document_counters`, streamed UTF-8 BOM CSV export, real Excel (`.xlsx`) export via `exceljs`, and Puppeteer/Chromium PDF rendering with embedded `NotoSansDevanagari-Regular.ttf` font and hospital logos.
- `client/` — React 18 + TypeScript + Vite frontend reproducing the NiceAdmin layout, Civil Hospital login page, Dashboard (11 cards), OPD New/Re-entry, OPD Search, server-side OPD List, IPD admission, Report summary, Admin Doctor CRUD, and OPD Mode & Pricing settings.
- `database/migrations/` — Standalone idempotent SQL migrations for existing MySQL/MariaDB Laravel databases.
- `scripts/migrate-from-laravel.ts` — Dry-run & execute migration verification helper (row counts, counter sync, safe legacy `fatherhusband` prefix normalization).
- `tests/e2e/smoke.spec.ts` — Playwright end-to-end smoke test.

## Environment Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Configure your MySQL/MariaDB connection (`DB_DIALECT=mysql`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`), or use SQLite for isolated local development:
   ```env
   DB_DIALECT=sqlite
   DB_STORAGE=./database/dev.sqlite
   ```
3. Generate a strong `JWT_SECRET` (32+ characters) for production and set `SEED_ADMIN_*` / `SEED_STAFF_*` credentials.

## Install, Migrate, Seed & Run

```bash
# Install all workspace dependencies
npm install

# Run idempotent schema migrations (adds relation/relation_name columns, indexes, document_counters)
npm run db:migrate

# Seed admin/staff users and default doctors (add -- --with-sample for sample patients in fresh dev DBs)
npm run db:seed

# Start both backend (http://localhost:4000) and frontend (http://localhost:5173)
npm run dev

# Build all workspaces (shared, server, client)
npm run build

# Run unit + API integration + React Testing Library tests
npm test
```

## Migrating Existing Laravel MySQL/MariaDB Data

**Always take a backup first:**
```bash
mysqldump -u root -p laravel > laravel_backup_$(date +%Y%m%d).sql
```

1. Dry-run verification (read-only):
   ```bash
   npx tsx scripts/migrate-from-laravel.ts --dry-run
   ```
2. Execute migration (adds `relation`, `relation_name`, performance indexes, syncs `document_counters` from `MAX()` values, and safely splits `S/O`, `W/O`, `D/O` while preserving original `fatherhusband` text):
   ```bash
   npx tsx scripts/migrate-from-laravel.ts --execute
   ```
3. **Rollback**: Restore the backup via `mysql -u root -p laravel < laravel_backup_YYYYMMDD.sql`.

## Key Laravel Defects Fixed

| Defect in Laravel | Fix in Express + React |
|---|---|
| Re-entry called next-number preview and overwrote existing OPD/Sr | `/opd/reentry/:opdId` loads only the existing record; never calls `/opd/preview` or mutates counters |
| OPD Search assigned DB PK `sno` to `Sr.#` | Always returns and displays business `sr` |
| Relation prefix concatenated into `fatherhusband` causing `S/O S/O` duplication | Separate `relation` + `relation_name` columns, backward-compatible parser, original `fatherhusband` preserved |
| Client-controlled charge amount / stale `free_option` on PAID | Server derives final `chargesamount` & `tags` from DB pricing policy + emergency mode; strips `free_option` on PAID |
| Dashboard queried `'RTA Accident'` / `'Orthopedic'` while form saved `'RTA & Accident'` / `'Orthopedics'` | Dashboard counts both legacy and current names |
| Hardcoded `/laravel_setup` base URL | Environment-driven `/api` + Vite proxy + `APP_BASE_URL`/`CORS_ORIGIN` |
| IPD counter looped all rows taking last row | Atomic `SELECT ... FOR UPDATE` inside DB transaction with `MAX()` initialization |
| `pdf.blade.php` labeled FREE slips as `(EMERGENCY)` | Accurately prints `(FREE)`, `(GENERAL)`, or `(EMERGENCY)` |
| `records.js` Excel export was a toast stub | Real streamed `.xlsx` download via `exceljs` |
| Missing server-side validation, auth & CSRF on APIs | Zod validation, HttpOnly JWT cookie, double-submit `X-CSRF-Token`, role middleware (`admin` only for Doctors/Settings), Helmet, login rate limiter |
| Unbounded DataTables loading | Indexed server-side paginated/sortable/searchable queries + chunked UTF-8 BOM CSV streaming |

## Scripts & Verification

- `npm run typecheck` — TypeScript check across `shared`, `server`, `client`.
- `npm run build` — Production build for all three workspaces.
- `npm test` — Runs `server` Vitest/Supertest API integration suite + `client` Vitest/RTL UI tests.
- `npm run db:normalize-relations` — Runs legacy relation normalization (`-- --dry-run` supported).
- `npm run test:e2e` — Runs Playwright smoke test (`tests/e2e/smoke.spec.ts`) against running servers.

## Two Staff / Multi-PC Setup (Same Hospital Network / LAN)

This app supports multiple staff working simultaneously from different PCs with **atomic MySQL counters** (no duplicate OPD/IPD numbers) and **live Server-Sent Events (SSE) sync** (online staff count, instant General/Emergency theme switch across all PCs, auto-refreshing OPD/IPD previews, Dashboard, OPD List, and Doctors).

1. **Use MySQL/MariaDB on the main/host PC** (do NOT use SQLite for 2+ concurrent PCs):
   ```env
   DB_DIALECT=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=laravel
   DB_USERNAME=root
   DB_PASSWORD=your_password
   NODE_ENV=production
   COOKIE_SECURE=false
   ```
2. **Build and run the single server** (serves both the React UI and `/api/*` on port `4000` with zero CORS issues):
   ```bat
   npm run build
   npm run start --workspace=server
   ```
   The startup log prints the exact LAN address, e.g. `http://192.168.1.10:4000`.
3. **Allow port `4000` in Windows Firewall on the host PC** (run Command Prompt as Administrator once):
   ```bat
   netsh advfirewall firewall add rule name="Civil Hospital App" dir=in action=allow protocol=TCP localport=4000
   ```
4. **Open on Staff PC #2** (same Wi-Fi / Ethernet):
   - Open Chrome/Edge and go to `http://<HOST-PC-IP>:4000`
   - Sign in with the second staff account (`staff@civilhospital.local` or another account in `users`).
   - Both PCs show a green **`2 Live`** badge in the top navbar and sync in real time!

*(In dev mode, Vite is also configured with `host: true`, so `http://<HOST-PC-IP>:5173` works too.)*

## Routes

| Route | Access | Description |
|---|---|---|
| `/login` | Public | Civil Hospital branded login |
| `/home` (`/dashboard`) | Auth | 11 real-data IST dashboard cards + OPD mode modal |
| `/opd/new` (`/opd`) | Auth | New OPD entry with Hindi transliteration & server pricing |
| `/opd/reentry/:opdId` | Auth | Re-entry edit preserving existing OPD/Sr/counters |
| `/opd/search` (`/opdSearch`) | Auth | OPD lookup by ID, 12-hr time, business `sr`, update & print |
| `/opd/list` (`/listpage`) | Auth | Server-side paginated/sortable/searchable OPD table + CSV export |
| `/opd/:opdId/print` | Auth | Exact OPD slip preview, browser print & server PDF download |
| `/ipd` | Auth | IPD admission with OPD lookup, doctor dropdown & duplicate guard |
| `/ipd/:ipdId/print` | Auth | Exact IPD slip preview, browser print & server PDF download |
| `/report` (`/records`) | Auth | Multi-header Hindi report summary + Excel (`.xlsx`) & A4 landscape PDF |
| `/doctors` (`/doctor`) | Admin | Full Doctor CRUD with Hindi transliteration & CSV/print |
| `/settings` | Admin | Emergency OPD mode toggle & hospital pricing policy |
