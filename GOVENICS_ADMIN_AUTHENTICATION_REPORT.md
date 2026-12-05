# GOVENICS GRC — Cross-Application Admin Authentication Report

**Date:** 2026-12-05  
**Public Origin:** `https://govnics-murex.vercel.app/`  
**Admin Origin:** `https://govenics-admin.vercel.app/` (future `https://admin.govenics.com/`)  
**Shared Supabase Project:** `zwlkdgtkyvqelgeurvnj`

---

## 1. Cross-Origin Security Model

Browser cookies and `sessionStorage` are origin-specific. `govenics-admin` never shares raw tokens in URL query parameters or trusts frontend role claims.

1. **Handoff Initiation (`govnics-main` — `POST /api/admin/auth/handoff`):**
   - Validates credentials against `public.admin_profiles` (`bcrypt` cost 12) + rate limiting + lockout.
   - Generates a **single-use, 120-second authorization `code`** and `state` stored in shared Upstash Redis (`gov:admin:handoff:<code>`).
   - Redirects browser to `https://govenics-admin.vercel.app/auth/callback?code=...&state=...`.
2. **Code Exchange (`govenics-admin` — `POST /api/admin/auth/exchange-code`):**
   - Validates `state`, retrieves and **immediately deletes** `gov:admin:handoff:<code>` from Redis (preventing replay).
   - Verifies `admin_profiles.status === 'ACTIVE'` in Supabase.
   - Issues an `HttpOnly`, `SameSite=Lax`, `Secure` `govenics_admin_jwt` cookie (`isAdmin: true`, 30-min expiry) scoped to `govenics-admin.vercel.app` and records `ADMIN_SSO_HANDOFF_EXCHANGED` in `admin_activity_logs`.
3. **RBAC & Session Verification (`verifyAdminRequest`):**
   - Every protected `/api/admin/*` endpoint verifies JWT signature, `isAdmin === true`, Redis active session (`gov:admin:session:<id>`), and `admin_role_permissions` in Supabase.
   - Non-admin JWTs and unauthenticated requests receive `401`/`403`.
4. **Logout (`POST /api/admin/auth/logout`):**
   - Revokes session in Redis + Supabase `user_sessions`, logs `ADMIN_LOGOUT`, clears cookies, and redirects to `https://govnics-murex.vercel.app/`.

---

## 2. Supabase Redirect Allowlist Configuration

In **Supabase Dashboard → Authentication → URL Configuration**, add:
- **Site URL:** `https://govnics-murex.vercel.app`
- **Redirect URLs:**
  - `https://govnics-murex.vercel.app/**`
  - `https://govenics-admin.vercel.app/auth/callback`
  - `https://admin.govenics.com/auth/callback`
  - `http://localhost:5174/auth/callback`
