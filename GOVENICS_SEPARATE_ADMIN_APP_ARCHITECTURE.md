# GOVENICS GRC — Separate Admin Application Architecture Audit

**Date:** 2026-12-05  
**Public Application:** `govnics-main` (`https://govnics-murex.vercel.app/` / `https://govenics.com/`)  
**Separate Admin Application:** `govenics-admin` (`https://govenics-admin.vercel.app/`, future `https://admin.govenics.com/`)  
**Shared Supabase Project:** `zwlkdgtkyvqelgeurvnj` (`https://zwlkdgtkyvqelgeurvnj.supabase.co`)

---

## 1. Architecture Separation

| Concern | `govnics-main` (Public & Client Portal) | `govenics-admin` (Independent Admin App) |
|---|---|---|
| Repository | `janegracyint2027g3-ai/govnics` | Separate repo `govenics-admin` (`c:\Users\janeg\Downloads\govenics-admin`) |
| Vercel Project | `govnics-murex.vercel.app` | Separate Vercel project `govenics-admin.vercel.app` |
| Frontend | Public GRC site + Client `/dashboard` + `/grc/*` | Dedicated Admin UI (`/`, `/login`, `/auth/callback`, `/users`, `/leads`, etc.) |
| Backend API | `/api/*` (public, client, telemetry, `/api/admin/auth/handoff`) | Independent `/api/*` serverless gateway connecting to shared Supabase & Redis |
| Database | Supabase `zwlkdgtkyvqelgeurvnj` (shared) | Same Supabase `zwlkdgtkyvqelgeurvnj` (`admin_profiles`, `admin_roles`, `leads`, `registrations`, etc.) |
| Cache / Sessions | Upstash Redis (shared) | Same Upstash Redis (`gov:admin:handoff:*`, `gov:admin:session:*`) |

---

## 2. Cross-Origin Authentication Handoff (Cases A–E)

Because browser cookies and `sessionStorage` are origin-specific (`govnics-murex.vercel.app` vs `govenics-admin.vercel.app`), **no tokens or passwords are ever placed in URL query parameters**:

1. **Case A (Admin Login on Public Site):**
   - Admin submits credentials on `https://govnics-murex.vercel.app/login`.
   - `POST /api/admin/auth/handoff` verifies password & `admin_profiles.role_code`, generates a **single-use, 120-second authorization `code`** + `state` stored in Upstash Redis (`gov:admin:handoff:<code>`).
   - Browser redirects to `https://govenics-admin.vercel.app/auth/callback?code=...&state=...`.
   - `govenics-admin` calls its backend `POST /api/auth/exchange-code`, which validates `state`, consumes & deletes `gov:admin:handoff:<code>` from Redis, verifies `admin_profiles` in Supabase, sets an `HttpOnly` `govenics_admin_jwt` cookie on `govenics-admin.vercel.app`, and navigates to `/`.
2. **Case B (Regular User Login):**
   - Regular users authenticate via `/api/auth/login` and stay on `https://govnics-murex.vercel.app/dashboard`.
3. **Case C (Direct Unauthenticated Access to `govenics-admin`):**
   - `govenics-admin` checks `GET /api/auth/me`. Without a valid admin session, it redirects to `/login` on `govenics-admin` (or initiates SSO via `govnics-murex.vercel.app/login?redirect=admin`).
4. **Case D (Unauthorized User):**
   - Any non-admin JWT or suspended admin is rejected with `401`/`403` on the backend and shown an Access Denied screen with a link back to `https://govnics-murex.vercel.app/`.
5. **Case E (Logout):**
   - `POST /api/auth/logout` revokes the Redis session, updates `user_sessions`, logs `ADMIN_LOGOUT` in `admin_activity_logs`, clears cookies, and redirects to `https://govnics-murex.vercel.app/`.
