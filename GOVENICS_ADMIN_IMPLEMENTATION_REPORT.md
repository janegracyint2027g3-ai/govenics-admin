# GOVENICS GRC — Separate Admin Application Implementation Report

**Date:** 2026-12-05  
**Standalone Project Path:** `c:\Users\janeg\Downloads\govenics-admin`  
**Public Project Path:** `c:\Users\janeg\Downloads\govnics-main\govnics-main`

---

## 1. Independent Application Structure (`govenics-admin`)

- **Config & Build:** `package.json`, `vercel.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.cjs`, `.env.example`, `.gitignore`, `public/logo.png`.
- **Independent Serverless API Gateway:** `api/index.js`, `api/_handlers/admin/index.js` (including `/api/admin/auth/exchange-code`), `api/_lib/admin/adminAuthService.js`, `api/_lib/{supabase,redis,jwt,cors,auth,dualStorageService}.js`.
- **Frontend (`src/`):**
  - `src/App.tsx`, `src/main.tsx`, `src/pages/AuthCallbackPage.tsx`, `src/pages/AccessDeniedPage.tsx`
  - `src/context/AdminAuthContext.tsx`, `src/components/admin/{AdminLayout,AdminDataTable}.tsx`
  - All 14 functional module pages + Login:
    - `/login` (`AdminLoginPage.tsx`)
    - `/` (`AdminOverviewPage.tsx` — 10 KPIs, 7 live Recharts visualizations, date filters)
    - `/users`, `/applications`, `/leads`, `/consultations`, `/analytics`, `/content`, `/knowledge-library`, `/knowledge-graph`, `/agents`, `/roles`, `/integrations`, `/audit-logs`, `/settings`

## 2. Public Application Updates (`govnics-main`)
- Added `POST /api/admin/auth/handoff` in `api/_handlers/admin/index.js`.
- Updated `src/pages/LoginPage.tsx` to initiate the cross-origin handoff when an admin signs in on `govnics-murex.vercel.app/login`.
- Replaced internal `/admin` routes in `src/App.tsx` with `ExternalAdminRedirect` pointing to `https://govenics-admin.vercel.app`.

## 3. Verification Results
- `govenics-admin` build (`npm run build`): **passed** (`1.37s`, CSS `20.18 kB`, JS `827.27 kB`).
- `govnics-main` build (`npm run build`): **passed** (`5.39s`).
- `govenics-admin` tests (`node test/cross_app_auth_test.mjs`): **All 5 cross-app auth & UI tests passed**.

## 4. Required Environment Variables & Deployment Steps

1. **Create a new GitHub repo** (e.g. `govenics-admin`) and push `c:\Users\janeg\Downloads\govenics-admin`:
   ```powershell
   cd c:\Users\janeg\Downloads\govenics-admin
   git remote add origin https://github.com/<your-org>/govenics-admin.git
   git push -u origin main
   ```
2. **Create a separate Vercel project** (`govenics-admin`) linked to that repo and set these environment variables (same shared Supabase, Upstash Redis, JWT secret, and Google Sheets URL):
   - `SUPABASE_URL`, `SUPABASE_SECRET_KEY`
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
   - `JWT_SECRET` *(must match `govnics-main`)*
   - `GOOGLE_SHEETS_URL`, `WORDPRESS_API_URL`, `RESEND_API_KEY`
   - `VITE_PUBLIC_SITE_URL=https://govnics-murex.vercel.app`
3. **In `govnics-main` Vercel project**, set `ADMIN_APP_URL=https://govenics-admin.vercel.app` and `VITE_ADMIN_APP_URL=https://govenics-admin.vercel.app`.
4. **In Supabase SQL Editor**, ensure `supabase/migrations/009_super_admin_portal_schema.sql` is applied.
