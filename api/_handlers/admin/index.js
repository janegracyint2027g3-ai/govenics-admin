// api/_handlers/admin/index.js
// Central GOVENICS Super Admin Portal API Handler (/api/admin/*)
// Enforces RBAC, Supabase + Redis persistence, and immutable audit logging.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { setCorsHeaders, handleOptions, successResponse, errorResponse } from "../../_lib/cors.js";
import { getSupabaseAdmin, getSupabaseConfig } from "../../_lib/supabase.js";
import { redis } from "../../_lib/redis.js";
import { runComplianceWorklistAgents, COMPLIANCE_WORKLIST_TEMPLATES } from "../../_lib/complianceWorklistAgents.js";
import { retryPendingSyncJobs } from "../../_lib/dualStorageService.js";
import {
  ADMIN_JWT_EXPIRY_SECONDS,
  adminLogin,
  adminLogout,
  changeAdminPassword,
  createPasswordResetToken,
  getPermissionsForRole,
  logAdminActivity,
  resetAdminPasswordWithToken,
  verifyAdminRequest,
} from "../../_lib/admin/adminAuthService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORTS_DIRS = [
  path.resolve(process.cwd(), "compliance_platform", "reports"),
  path.resolve(__dirname, "..", "..", "..", "compliance_platform", "reports"),
];

function readJsonReport(filename, fallback = null) {
  for (const dir of REPORTS_DIRS) {
    try {
      const p = path.join(dir, filename);
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf-8"));
    } catch { /* try next path */ }
  }
  return fallback;
}

function decodeWpText(raw = "") {
  return String(raw)
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&#8216;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWpEndpoint(baseUrl, endpoint, headers = {}) {
  const authed = Boolean(headers.Authorization);
  const query = authed ? "per_page=100&status=publish,draft" : "per_page=100";
  const url = `${baseUrl}/${endpoint}?${query}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok && authed && (res.status === 401 || res.status === 403)) {
    const pubRes = await fetch(`${baseUrl}/${endpoint}?per_page=100`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!pubRes.ok) return [];
    const data = await pubRes.json();
    return Array.isArray(data) ? data : [];
  }
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

async function fetchLiveWordpressContent() {
  // Strictly connect ONLY to https://cms.govenics.com/ (ignore any stale external WORDPRESS_API_URL)
  const baseUrl = "https://cms.govenics.com/wp-json/wp/v2";
  const username = process.env.WORDPRESS_USERNAME || "";
  const rawPass = process.env.WORDPRESS_APP_PASSWORD || "";
  const headers = {};
  if (username && rawPass) {
    const appPass = rawPass.replace(/\s+/g, "");
    headers.Authorization = `Basic ${Buffer.from(`${username}:${appPass}`).toString("base64")}`;
  }

  try {
    const [rawPosts, rawPages] = await Promise.all([
      fetchWpEndpoint(baseUrl, "posts", headers),
      fetchWpEndpoint(baseUrl, "pages", headers),
    ]);
    const normalize = (item, kind) => ({
      id: item.id,
      wp_id: item.id,
      slug: item.slug || "",
      title: decodeWpText(item.title?.rendered || item.slug || `${kind} #${item.id}`),
      status: item.status || "publish",
      type: kind,
      link: item.link || "",
      date: item.date || "",
      modified: item.modified || "",
    });
    const isExcludedStudentAssessment = (item) => {
      const link = String(item.link || "").toLowerCase();
      const slug = String(item.slug || "").toLowerCase();
      const title = String(item.title || "").trim();
      return (
        link.includes("/student-video-assessment") ||
        slug.startsWith("student-") ||
        /^student\s+[0-9a-f-]{8,}/i.test(title)
      );
    };
    const posts = rawPosts.map((p) => normalize(p, "post")).filter((p) => !isExcludedStudentAssessment(p));
    const pages = rawPages.map((p) => normalize(p, "page")).filter((p) => !isExcludedStudentAssessment(p));
    return {
      connected: posts.length > 0 || pages.length > 0,
      baseUrl,
      posts,
      pages,
    };
  } catch {
    return { connected: false, baseUrl, posts: [], pages: [] };
  }
}

function isLocalhost(row = {}) {
  const txt = [row.page_path, row.page_url, row.referrer, row.organization, row.ip_address]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return txt.includes("localhost") || txt.includes("127.0.0.1") || txt.includes("0.0.0.0") || txt.includes(".local");
}

function parseBody(req) {
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body || {};
}

function getDateWindow(range = "30d", fromParam = null, toParam = null) {
  const now = new Date();
  const to = toParam ? new Date(toParam) : now;
  const daysMap = { today: 1, "1d": 1, "7d": 7, "30d": 30, "90d": 90 };
  const days = daysMap[range] || 30;
  const from = fromParam ? new Date(fromParam) : new Date(to.getTime() - days * 86400_000);
  const span = Math.max(to.getTime() - from.getTime(), 86400_000);
  const prevTo = new Date(from.getTime());
  const prevFrom = new Date(from.getTime() - span);
  return {
    fromIso: from.toISOString(),
    toIso: to.toISOString(),
    prevFromIso: prevFrom.toISOString(),
    prevToIso: prevTo.toISOString(),
  };
}

export default async function handler(req, res) {
  setCorsHeaders(res, req.headers?.origin);
  if (handleOptions(req, res)) return;

  const parsed = new URL(req.url || "/", `https://${req.headers?.host || "localhost"}`);
  const pathname = parsed.pathname.replace(/\/$/, "");
  const ip =
    req.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.headers?.["x-real-ip"] ||
    req.socket?.remoteAddress ||
    "unknown";
  const userAgent = req.headers?.["user-agent"] || "Web Browser";
  const body = parseBody(req);

  try {
    // ── Public Admin Auth Endpoints ─────────────────────────────────────────
    // ── Cross-Origin Admin Handoff (Single-Use Code + State in Redis, NO tokens in URL) ──
    if (pathname === "/api/admin/auth/handoff" && req.method === "POST") {
      const result = await adminLogin(body.email, body.password, ip, userAgent);
      if (!result.ok) return errorResponse(res, result.status, result.error);

      const cryptoMod = await import("crypto");
      const code = cryptoMod.randomBytes(24).toString("hex");
      const state = body.state || cryptoMod.randomBytes(16).toString("hex");
      await redis.setex(
        `gov:admin:handoff:${code}`,
        120,
        JSON.stringify({
          adminId: result.admin.id,
          email: result.admin.email,
          roleCode: result.admin.roleCode,
          state,
          ip,
        })
      );

      const adminAppBase = (process.env.ADMIN_APP_URL || "https://govenics-admin.vercel.app").replace(/\/$/, "");
      return successResponse(res, {
        code,
        state,
        redirectUrl: `${adminAppBase}/auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
      });
    }

    // ── Exchange Cross-Origin Handoff Code for Admin Session Cookie ─────────
    if (pathname === "/api/admin/auth/exchange-code" && req.method === "POST") {
      const { code, state } = body;
      if (!code) return errorResponse(res, 400, "Authorization code is required.");

      const raw = await redis.get(`gov:admin:handoff:${code}`);
      if (!raw) return errorResponse(res, 401, "Invalid or expired authorization code.");
      await redis.del(`gov:admin:handoff:${code}`);

      const supabase = getSupabaseAdmin();
      if (!supabase) return errorResponse(res, 503, "Supabase database not configured.");

      const handoff = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (state && handoff.state && state !== handoff.state) {
        return errorResponse(res, 403, "Invalid callback state.");
      }

      const { data: admin } = await supabase
        .from("admin_profiles")
        .select("id, email, full_name, role_code, status, must_change_password, last_login_at")
        .eq("id", handoff.adminId)
        .maybeSingle();

      if (!admin || admin.status !== "ACTIVE") {
        return errorResponse(res, 403, "Administrator account is inactive or unauthorized.");
      }

      const { signJwt } = await import("../../_lib/jwt.js");
      const { v4: uuidv4 } = await import("uuid");
      const sessionId = `ADM-${uuidv4()}`;
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + ADMIN_JWT_EXPIRY_SECONDS * 1000).toISOString();
      const jwt = signJwt(
        {
          sub: admin.id,
          adminId: admin.id,
          sessionId,
          email: admin.email,
          fullName: admin.full_name,
          roleCode: admin.role_code,
          isAdmin: true,
        },
        { expiresIn: ADMIN_JWT_EXPIRY_SECONDS }
      );

      await redis.setex(
        `gov:admin:session:${sessionId}`,
        ADMIN_JWT_EXPIRY_SECONDS,
        JSON.stringify({
          sessionId,
          userId: admin.id,
          email: admin.email,
          fullName: admin.full_name,
          roleCode: admin.role_code,
          status: "Active",
          ip,
          userAgent,
          createdAt: nowIso,
          lastActive: nowIso,
          expiresAt,
        })
      );

      const permissions = await getPermissionsForRole(admin.role_code);
      await logAdminActivity({
        adminUserId: admin.id,
        adminEmail: admin.email,
        action: "ADMIN_SSO_HANDOFF_EXCHANGED",
        module: "auth",
        recordId: sessionId,
        ipAddress: ip,
        result: "SUCCESS",
        description: "Cross-origin authorization code exchanged for Admin Portal session.",
      });

      const isProd = process.env.NODE_ENV === "production";
      const cookieOpts = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${ADMIN_JWT_EXPIRY_SECONDS}${isProd ? "; Secure" : ""}`;
      res.setHeader("Set-Cookie", [
        `govenics_admin_jwt=${encodeURIComponent(jwt)}; ${cookieOpts}`,
        `govenics_admin_session=${encodeURIComponent(sessionId)}; ${cookieOpts}`,
      ]);

      return successResponse(res, {
        token: jwt,
        sessionId,
        expiresAt,
        mustChangePassword: Boolean(admin.must_change_password),
        admin: {
          id: admin.id,
          email: admin.email,
          fullName: admin.full_name,
          roleCode: admin.role_code,
          status: admin.status,
          mustChangePassword: Boolean(admin.must_change_password),
          lastLoginAt: admin.last_login_at,
        },
        permissions,
      });
    }

    if (pathname === "/api/admin/auth/login" && req.method === "POST") {
      const result = await adminLogin(body.email, body.password, ip, userAgent);
      if (!result.ok) return errorResponse(res, result.status, result.error);

      const isProd = process.env.NODE_ENV === "production";
      const cookieOpts = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${ADMIN_JWT_EXPIRY_SECONDS}${isProd ? "; Secure" : ""}`;
      res.setHeader("Set-Cookie", [
        `govenics_admin_jwt=${encodeURIComponent(result.token)}; ${cookieOpts}`,
        `govenics_admin_session=${encodeURIComponent(result.sessionId)}; ${cookieOpts}`,
      ]);
      return successResponse(res, result);
    }

    if (pathname === "/api/admin/auth/forgot-password" && req.method === "POST") {
      const r = await createPasswordResetToken(body.email, ip);
      return successResponse(res, r, r.status);
    }

    if (pathname === "/api/admin/auth/reset-password" && req.method === "POST") {
      const r = await resetAdminPasswordWithToken(body.token, body.newPassword, ip);
      if (!r.ok) return errorResponse(res, r.status, r.error);
      return successResponse(res, r);
    }

    // ── Protected Admin Auth Endpoints ──────────────────────────────────────
    if (pathname === "/api/admin/auth/me" && req.method === "GET") {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      return successResponse(res, {
        admin: auth.admin,
        permissions: auth.permissions,
        mustChangePassword: auth.admin.mustChangePassword,
      });
    }

    if (pathname === "/api/admin/auth/logout" && req.method === "POST") {
      const auth = await verifyAdminRequest(req);
      if (auth.ok) await adminLogout(auth.sessionId, auth.admin, ip);
      res.setHeader("Set-Cookie", [
        "govenics_admin_jwt=; Path=/; HttpOnly; Max-Age=0",
        "govenics_admin_session=; Path=/; HttpOnly; Max-Age=0",
      ]);
      return successResponse(res, { message: "Logged out." });
    }

    if (pathname === "/api/admin/auth/change-password" && req.method === "POST") {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const r = await changeAdminPassword(auth.admin, body.currentPassword, body.newPassword, ip);
      if (!r.ok) return errorResponse(res, r.status, r.error);
      return successResponse(res, { message: "Password updated successfully." });
    }

    const supabase = getSupabaseAdmin();

    // ── 0. Live Header Banner Summary (Compliances, Upcoming, Missed, Analytics, Notifications)
    if (pathname === "/api/admin/header-summary" && req.method === "GET") {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      let compliances = 0;
      let upcoming = 0;
      let missed = 0;
      let analytics = 0;
      let notifications = [];
      const complianceItems = [];

      const isRawId = (v = "") =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v) ||
        /^(cmp|usr|org|ent)[_-][a-z0-9_-]{8,}$/i.test(v) ||
        (v.length > 24 && !/\s/.test(v));

      const resolveCompanyLabel = async (cid, fallbackName = "") => {
        if (fallbackName && fallbackName !== "Primary Organization" && !isRawId(fallbackName)) {
          return fallbackName;
        }
        if (cid && companyNameById.has(cid)) {
          return companyNameById.get(cid);
        }
        if (cid) {
          try {
            const cRaw = await redis.get(`govenics:company:${cid}`);
            const cObj = cRaw ? (typeof cRaw === "string" ? JSON.parse(cRaw) : cRaw) : null;
            if (cObj?.companyName && !isRawId(cObj.companyName)) {
              companyNameById.set(cid, cObj.companyName);
              return cObj.companyName;
            }
          } catch { /* ignore */ }
        }
        return "Registered Enterprise";
      };

      const todayIso = new Date().toISOString().slice(0, 10);
      const companyNameById = new Map();

      // 1. Check Supabase tables (compliance_cycles, compliance_obligations, traffic_analytics, admin_notifications)
      if (supabase) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const [cyclesRes, obRes, trafficRes, notifRes, regsRes, orgsRes] = await Promise.all([
          supabase.from("compliance_cycles").select("id, company_id, period_label, status, due_date").limit(1000).then((r) => r, () => ({ data: null })),
          supabase.from("compliance_obligations").select("id, company_id, regulatory_name, legislation, status, due_date").limit(1000).then((r) => r, () => ({ data: null })),
          supabase.from("traffic_analytics").select("id, page_path, page_url, referrer, organization, ip_address").gte("created_at", thirtyDaysAgo).limit(2000).then((r) => r, () => ({ data: [] })),
          supabase.from("admin_notifications").select("*").order("created_at", { ascending: false }).limit(8).then((r) => r, () => ({ data: [] })),
          supabase.from("registrations").select("user_id, company_name").limit(500).then((r) => r, () => ({ data: [] })),
          supabase.from("organisations").select("company_id, company_name").limit(500).then((r) => r, () => ({ data: [] })),
        ]);

        for (const rg of regsRes?.data || []) {
          if (rg.user_id && rg.company_name) companyNameById.set(rg.user_id, rg.company_name);
        }
        for (const og of orgsRes?.data || []) {
          if (og.company_id && og.company_name) companyNameById.set(og.company_id, og.company_name);
        }

        const cycleRows = Array.isArray(cyclesRes?.data) ? cyclesRes.data : [];
        const obRows = Array.isArray(obRes?.data) ? obRes.data : [];
        const activeRows = cycleRows.length > 0 ? cycleRows : obRows;

        for (const r of activeRows) {
          compliances += 1;
          const st = String(r.status || "");
          const due = String(r.due_date || "").slice(0, 10);
          let bucket = "completed";
          if (st === "Overdue" || (due && due < todayIso && st !== "Completed" && st !== "Not Applicable")) {
            missed += 1;
            bucket = "missed";
          } else if (st !== "Completed" && st !== "Not Applicable") {
            upcoming += 1;
            bucket = "upcoming";
          }
          if (complianceItems.length < 150) {
            complianceItems.push({
              id: r.id,
              title: r.regulatory_name || r.period_label || "Compliance Cycle",
              company: await resolveCompanyLabel(r.company_id),
              category: r.legislation || "Statutory Compliance",
              dueDate: due || "—",
              status: st || "Pending",
              bucket,
            });
          }
        }

        const prodTraffic = (trafficRes?.data || []).filter((r) => !isLocalhost(r));
        analytics = prodTraffic.length;
        notifications = Array.isArray(notifRes?.data) ? notifRes.data : [];
      }

      // 2. If Supabase compliance tables had 0 rows, also check live Redis periodicity/checklist stores
      if (compliances === 0) {
        try {
          const pKeys = (typeof redis.keys === "function" ? await redis.keys("govenics:periodicity:*") : []) || [];
          for (const k of pKeys.slice(0, 50)) {
            const raw = await redis.get(k);
            const store = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : null;
            const ruleMap = new Map((store?.rules || []).map((r) => [r.id, r]));
            for (const c of store?.cycles || []) {
              compliances += 1;
              const st = String(c.status || "");
              const due = String(c.dueDate || "").slice(0, 10);
              let bucket = "completed";
              if (st === "Overdue" || (due && due < todayIso && st !== "Completed" && st !== "Not Applicable")) {
                missed += 1;
                bucket = "missed";
              } else if (st !== "Completed" && st !== "Not Applicable") {
                upcoming += 1;
                bucket = "upcoming";
              }
              if (complianceItems.length < 150) {
                const rule = ruleMap.get(c.ruleId);
                const cid = k.replace("govenics:periodicity:", "");
                const resolvedOrg = await resolveCompanyLabel(
                  cid,
                  c.entityName || rule?.entityName || store?.entities?.[0]?.entityName || ""
                );
                complianceItems.push({
                  id: c.id,
                  title: rule?.complianceName || c.periodLabel || "Compliance Cycle",
                  company: resolvedOrg,
                  category: rule?.complianceCategory || rule?.periodicityType || "Periodicity",
                  dueDate: due || "—",
                  status: st || "Upcoming",
                  bucket,
                });
              }
            }
          }
          if (compliances === 0) {
            const cKeys = (typeof redis.keys === "function" ? await redis.keys("govenics:checklist:*") : []) || [];
            for (const k of cKeys.slice(0, 50)) {
              const raw = await redis.get(k);
              const chk = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : null;
              for (const it of chk?.items || []) {
                compliances += 1;
                let bucket = "completed";
                if (it.status === "Overdue") { missed += 1; bucket = "missed"; }
                else if (it.status !== "Completed" && it.status !== "Not Applicable") { upcoming += 1; bucket = "upcoming"; }
                if (complianceItems.length < 150) {
                  const cid = k.replace("govenics:checklist:", "");
                  complianceItems.push({
                    id: it.ruleId,
                    title: it.title,
                    company: await resolveCompanyLabel(cid, chk?.companyName || ""),
                    category: it.category || "Checklist",
                    dueDate: it.internalDeadline || it.deadline || "—",
                    status: it.status || "Not Started",
                    bucket,
                  });
                }
              }
            }
          }
        } catch {
          // Non-blocking Redis scan
        }
      }

      return successResponse(res, {
        compliances,
        upcoming,
        missed,
        analytics,
        complianceItems,
        notificationsCount: notifications.length,
        notifications,
      });
    }

    // ── 1. Overview KPIs & Trends ───────────────────────────────────────────
    if (pathname === "/api/admin/overview" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "dashboard:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      if (!supabase) return errorResponse(res, 503, "Supabase database not configured.");

      const range = parsed.searchParams.get("range") || "30d";
      const { fromIso, toIso, prevFromIso, prevToIso } = getDateWindow(
        range,
        parsed.searchParams.get("from"),
        parsed.searchParams.get("to")
      );

      const [
        regRes, adminsRes, leadsRes, consultRes, strategyRes,
        careerRes, partnerRes, trafficRes, behavRes, logsRes, notifsRes,
        prevLeadsRes, prevTrafficRes, prevConsultRes, prevStrategyRes, prevBehavRes, prevRegRes,
      ] = await Promise.all([
        supabase.from("registrations").select("id, registration_status, created_at"),
        supabase.from("admin_profiles").select("id, status"),
        supabase.from("leads").select("id, full_name, company, lead_source, status, created_at").gte("created_at", fromIso).lte("created_at", toIso),
        supabase.from("consultation_requests").select("id, status, created_at").gte("created_at", fromIso).lte("created_at", toIso),
        supabase.from("strategy_sessions").select("id, booking_status, created_at").gte("created_at", fromIso).lte("created_at", toIso),
        supabase.from("career_applications").select("id, status, created_at"),
        supabase.from("partner_applications").select("id, status, created_at"),
        supabase.from("traffic_analytics").select("id, visitor_id, session_id, page_path, traffic_source, ip_location, ip_address, created_at").gte("created_at", fromIso).lte("created_at", toIso).limit(2000),
        supabase.from("behavioral_metrics").select("id, action, category, ip_address, created_at").gte("created_at", fromIso).lte("created_at", toIso).limit(2000),
        supabase.from("admin_activity_logs").select("activity_id, admin_email, action, module, result, created_at, description").order("created_at", { ascending: false }).limit(40),
        supabase.from("admin_notifications").select("*").order("created_at", { ascending: false }).limit(10),
        supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", prevFromIso).lt("created_at", prevToIso),
        supabase.from("traffic_analytics").select("id, ip_address").gte("created_at", prevFromIso).lt("created_at", prevToIso),
        supabase.from("consultation_requests").select("id", { count: "exact", head: true }).gte("created_at", prevFromIso).lt("created_at", prevToIso),
        supabase.from("strategy_sessions").select("id", { count: "exact", head: true }).gte("created_at", prevFromIso).lt("created_at", prevToIso),
        supabase.from("behavioral_metrics").select("id, ip_address").gte("created_at", prevFromIso).lt("created_at", prevToIso),
        supabase.from("registrations").select("id", { count: "exact", head: true }).gte("created_at", prevFromIso).lt("created_at", prevToIso),
      ]);

      const regs = regRes.data || [];
      const admins = adminsRes.data || [];
      const leads = leadsRes.data || [];
      const consults = consultRes.data || [];
      const strategies = strategyRes.data || [];
      const apps = [...(careerRes.data || []), ...(partnerRes.data || [])];
      const traffic = (trafficRes.data || []).filter((r) => !isLocalhost(r));
      const behav = (behavRes.data || []).filter((r) => !isLocalhost(r));
      const prevTrafficCount = (prevTrafficRes.data || []).filter((r) => !isLocalhost(r)).length;
      const prevBehavCount = (prevBehavRes.data || []).filter((r) => !isLocalhost(r)).length;
      const prevConsultsCount = (prevConsultRes.count || 0) + (prevStrategyRes.count || 0);
      const regsInPeriod = regs.filter((r) => r.created_at && r.created_at >= fromIso && r.created_at <= toIso).length;

      // Group daily trends
      const dayBuckets = new Map();
      const bump = (iso, key) => {
        const day = String(iso || "").slice(0, 10);
        if (!day) return;
        if (!dayBuckets.has(day)) {
          dayBuckets.set(day, { date: day, pageViews: 0, cta: 0, leads: 0, consultations: 0, registrations: 0 });
        }
        dayBuckets.get(day)[key]++;
      };
      traffic.forEach((t) => bump(t.created_at, "pageViews"));
      behav.forEach((b) => bump(b.created_at, "cta"));
      leads.forEach((l) => bump(l.created_at, "leads"));
      consults.forEach((c) => bump(c.created_at, "consultations"));
      strategies.forEach((s) => bump(s.created_at, "consultations"));
      regs.forEach((r) => {
        if (r.created_at && r.created_at >= fromIso && r.created_at <= toIso) {
          bump(r.created_at, "registrations");
        }
      });

      // Day-of-week activity pattern (real Mon-Sun breakdown)
      const dowNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const dowBuckets = dowNames.map((day) => ({ day, pageViews: 0, cta: 0, leads: 0 }));
      traffic.forEach((t) => {
        const d = new Date(t.created_at);
        if (!Number.isNaN(d.getTime())) dowBuckets[d.getDay()].pageViews += 1;
      });
      behav.forEach((b) => {
        const d = new Date(b.created_at);
        if (!Number.isNaN(d.getTime())) dowBuckets[d.getDay()].cta += 1;
      });
      leads.forEach((l) => {
        const d = new Date(l.created_at);
        if (!Number.isNaN(d.getTime())) dowBuckets[d.getDay()].leads += 1;
      });
      // Reorder Mon..Sun
      const dayOfWeekActivity = [...dowBuckets.slice(1), dowBuckets[0]];

      const sourceMap = new Map();
      const geoMap = new Map();
      const pageMap = new Map();
      const uniqueVisitors = new Set();
      for (const t of traffic) {
        const src = t.traffic_source || "Direct";
        sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
        const geo = t.ip_location || "Unknown";
        geoMap.set(geo, (geoMap.get(geo) || 0) + 1);
        const pg = t.page_path || "/";
        pageMap.set(pg, (pageMap.get(pg) || 0) + 1);
        if (t.visitor_id) uniqueVisitors.add(t.visitor_id);
      }

      const leadStageMap = new Map();
      const leadSourceMap = new Map();
      for (const l of leads) {
        const st = l.status || "New";
        leadStageMap.set(st, (leadStageMap.get(st) || 0) + 1);
        const ls = l.lead_source || "Website";
        leadSourceMap.set(ls, (leadSourceMap.get(ls) || 0) + 1);
      }

      // Lightweight normalized records for interactive cross-filtering & drill-down on frontend
      const trafficRecords = traffic.slice(0, 1500).map((t) => ({
        date: String(t.created_at || "").slice(0, 10),
        source: t.traffic_source || "Direct",
        page: t.page_path || "/",
        geo: t.ip_location || "Unknown",
      }));
      const leadRecords = leads.slice(0, 500).map((l) => ({
        id: l.id,
        name: l.full_name || "Lead",
        company: l.company || "—",
        source: l.lead_source || "Website",
        status: l.status || "New",
        date: String(l.created_at || "").slice(0, 10),
      }));

      return successResponse(res, {
        kpis: {
          totalRegisteredUsers: regs.length,
          registrationsInPeriod: regsInPeriod,
          verifiedUsers: regs.filter((r) => r.registration_status === "Active" || r.registration_status === "Verified").length,
          activeUsers: regs.filter((r) => r.registration_status !== "Suspended").length,
          suspendedUsers: regs.filter((r) => r.registration_status === "Suspended").length,
          totalAdministrators: admins.length,
          totalLeads: leads.length,
          totalConsultations: consults.length + strategies.length,
          totalApplications: apps.length,
          websitePageViews: traffic.length,
          uniqueVisitors: uniqueVisitors.size,
          ctaInteractions: behav.length,
          previousPeriod: {
            leads: prevLeadsRes.count || 0,
            pageViews: prevTrafficCount,
            cta: prevBehavCount,
            consultations: prevConsultsCount,
            registrations: prevRegRes.count || 0,
          },
        },
        trends: Array.from(dayBuckets.values()).sort((a, b) => a.date.localeCompare(b.date)),
        dayOfWeekActivity,
        trafficSources: Array.from(sourceMap.entries()).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value })),
        geoDistribution: Array.from(geoMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, value]) => ({ name, value })),
        topPages: Array.from(pageMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, value]) => ({ name, value })),
        leadConversionStages: Array.from(leadStageMap.entries()).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value })),
        leadSources: Array.from(leadSourceMap.entries()).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value })),
        trafficRecords,
        leadRecords,
        recentActivities: logsRes.data || [],
        notifications: notifsRes.data || [],
      });
    }

    // ── 2. User Management ──────────────────────────────────────────────────
    if (pathname === "/api/admin/users") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "users:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const [regRes, loginsRes] = await Promise.all([
          supabase.from("registrations").select("*").order("created_at", { ascending: false }).limit(200),
          supabase.from("user_logins").select("email, created_at, login_status, ip_address").order("created_at", { ascending: false }).limit(200),
        ]);
        const lastLoginMap = new Map();
        for (const l of loginsRes.data || []) {
          if (l.email && !lastLoginMap.has(l.email)) lastLoginMap.set(l.email, l.created_at);
        }
        const users = (regRes.data || []).map((u) => ({
          ...u,
          last_login: lastLoginMap.get(u.business_email) || null,
        }));
        return successResponse(res, { users, loginHistory: loginsRes.data || [] });
      }
      if (req.method === "PATCH") {
        const auth = await verifyAdminRequest(req, "users:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const { id, registration_status, full_name, company_name, role } = body;
        if (!id) return errorResponse(res, 400, "User id is required.");
        const patch = {};
        if (registration_status) patch.registration_status = registration_status;
        if (full_name) patch.full_name = full_name;
        if (company_name) patch.company_name = company_name;
        if (role) patch.registration_type = role;
        const { data, error } = await supabase.from("registrations").update(patch).eq("id", id).select().single();
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "USER_UPDATED",
          module: "users",
          recordId: id,
          ipAddress: ip,
          description: `Updated user ${data.business_email || id}: ${JSON.stringify(patch)}`,
        });
        return successResponse(res, { user: data });
      }
      if (req.method === "DELETE") {
        const auth = await verifyAdminRequest(req, "users:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const id = parsed.searchParams.get("id") || body.id;
        if (!id) return errorResponse(res, 400, "User id is required.");
        const { error } = await supabase.from("registrations").delete().eq("id", id);
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "USER_DELETED",
          module: "users",
          recordId: id,
          ipAddress: ip,
          description: `Deleted user record ${id}.`,
        });
        return successResponse(res, { deleted: true });
      }
    }

    // ── 3. Application Management ───────────────────────────────────────────
    if (pathname === "/api/admin/applications") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "applications:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const [careerRes, partnerRes] = await Promise.all([
          supabase.from("career_applications").select("*").order("created_at", { ascending: false }).limit(150),
          supabase.from("partner_applications").select("*").order("created_at", { ascending: false }).limit(150),
        ]);
        const applications = [
          ...(careerRes.data || []).map((a) => ({ ...a, application_type: "Career" })),
          ...(partnerRes.data || []).map((a) => ({ ...a, application_type: "Partner" })),
        ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        return successResponse(res, { applications });
      }
      if (req.method === "PATCH") {
        const auth = await verifyAdminRequest(req, "applications:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const { id, application_type, status, assigned_to, remarks } = body;
        const table = application_type === "Partner" ? "partner_applications" : "career_applications";
        const { data: existing } = await supabase.from(table).select("raw_payload").eq("id", id).single();
        const history = Array.isArray(existing?.raw_payload?.history) ? existing.raw_payload.history : [];
        history.unshift({ by: auth.admin.email, status, remarks, at: new Date().toISOString() });
        const { data, error } = await supabase
          .from(table)
          .update({
            status,
            raw_payload: { ...(existing?.raw_payload || {}), assigned_to, remarks, history },
          })
          .eq("id", id)
          .select()
          .single();
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "APPLICATION_REVIEWED",
          module: "applications",
          recordId: id,
          ipAddress: ip,
          description: `${application_type} application set to ${status}.`,
        });
        return successResponse(res, { application: data });
      }
    }

    // ── 4. Lead Management ──────────────────────────────────────────────────
    if (pathname === "/api/admin/leads") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "leads:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(250);
        if (error) return errorResponse(res, 500, error.message);
        return successResponse(res, { leads: data || [] });
      }
      if (req.method === "PATCH") {
        const auth = await verifyAdminRequest(req, "leads:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const { id, status, assigned_to, follow_up_note } = body;
        const { data: existing } = await supabase.from("leads").select("raw_payload").eq("id", id).single();
        const { data, error } = await supabase
          .from("leads")
          .update({
            status,
            raw_payload: { ...(existing?.raw_payload || {}), assigned_to, follow_up_note, updated_by: auth.admin.email },
          })
          .eq("id", id)
          .select()
          .single();
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "LEAD_UPDATED",
          module: "leads",
          recordId: id,
          ipAddress: ip,
          description: `Lead stage updated to ${status} (assigned: ${assigned_to || "unassigned"}).`,
        });
        return successResponse(res, { lead: data });
      }
    }

    // ── 5. Enquiries & Consultations ────────────────────────────────────────
    if (pathname === "/api/admin/consultations") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "consultations:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const [consultRes, stratRes, chatRes] = await Promise.all([
          supabase.from("consultation_requests").select("*").order("created_at", { ascending: false }).limit(150),
          supabase.from("strategy_sessions").select("*").order("created_at", { ascending: false }).limit(150),
          supabase.from("chatbot_leads").select("*").order("created_at", { ascending: false }).limit(100),
        ]);
        const items = [
          ...(consultRes.data || []).map((c) => ({ ...c, enquiry_type: "GRC Audit / Consultation" })),
          ...(stratRes.data || []).map((s) => ({ ...s, email: s.business_email, status: s.booking_status, enquiry_type: "Strategy Session" })),
          ...(chatRes.data || []).map((ch) => ({ ...ch, enquiry_type: "Chatbot Enquiry" })),
        ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        return successResponse(res, { consultations: items });
      }
      if (req.method === "PATCH") {
        const auth = await verifyAdminRequest(req, "consultations:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const { id, enquiry_type, status, assigned_to, scheduled_date, notes } = body;
        const table = enquiry_type === "Strategy Session"
          ? "strategy_sessions"
          : enquiry_type === "Chatbot Enquiry"
          ? "chatbot_leads"
          : "consultation_requests";
        const statusCol = table === "strategy_sessions" ? "booking_status" : "status";
        const { data: existing } = await supabase.from(table).select("raw_payload").eq("id", id).single();
        const { data, error } = await supabase
          .from(table)
          .update({
            [statusCol]: status,
            raw_payload: { ...(existing?.raw_payload || {}), assigned_to, scheduled_date, notes },
          })
          .eq("id", id)
          .select()
          .single();
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "CONSULTATION_UPDATED",
          module: "consultations",
          recordId: id,
          ipAddress: ip,
          description: `${enquiry_type} updated to ${status}.`,
        });
        return successResponse(res, { consultation: data });
      }
    }

    // ── 6. Website Analytics ────────────────────────────────────────────────
    if (pathname === "/api/admin/analytics" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "analytics:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const [trafficRes, behavRes, dailyRep, weeklyRep, monthlyRep] = await Promise.all([
        supabase.from("traffic_analytics").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("behavioral_metrics").select("*").order("created_at", { ascending: false }).limit(300),
        supabase.from("daily_reports").select("*").order("created_at", { ascending: false }).limit(14),
        supabase.from("weekly_reports").select("*").order("created_at", { ascending: false }).limit(8),
        supabase.from("monthly_reports").select("*").order("created_at", { ascending: false }).limit(6),
      ]);
      const traffic = (trafficRes.data || []).filter((r) => !isLocalhost(r));
      const behav = (behavRes.data || []).filter((r) => !isLocalhost(r));
      const visitors = new Set(traffic.map((t) => t.visitor_id).filter(Boolean));
      const sessions = new Map();
      const pages = new Map();
      for (const t of traffic) {
        if (t.session_id) sessions.set(t.session_id, (sessions.get(t.session_id) || 0) + 1);
        pages.set(t.page_path || "/", (pages.get(t.page_path || "/") || 0) + 1);
      }
      const singlePage = Array.from(sessions.values()).filter((c) => c === 1).length;
      return successResponse(res, {
        summary: {
          totalVisitors: traffic.length,
          uniqueVisitors: visitors.size,
          pageViews: traffic.length,
          sessions: sessions.size,
          bounceRatePct: sessions.size ? Number(((singlePage / sessions.size) * 100).toFixed(2)) : 0,
          ctaClicks: behav.length,
        },
        popularPages: Array.from(pages.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([page, views]) => ({ page, views })),
        reports: { daily: dailyRep.data || [], weekly: weeklyRep.data || [], monthly: monthlyRep.data || [] },
      });
    }

    // ── 7. Content Management ───────────────────────────────────────────────
    if (pathname === "/api/admin/content") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "content:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const cmsMapping = readJsonReport("cms_content_mapping.json", { mappings: [] });
        const blogsMapping = readJsonReport("govenics_blogs_cms_mapping.json", { posts: [] });
        const liveWp = await fetchLiveWordpressContent();

        const staticCms = (cmsMapping.mappings || []).map((r) => ({ ...r, content_type: r.content_type || "Compliance" }));
        const staticBlogs = (blogsMapping.posts || blogsMapping.mappings || []).map((r) => ({ ...r, content_type: r.content_type || "Blog" }));
        const seenWpIds = new Set(
          [...staticCms, ...staticBlogs].map((r) => r.wp_id).filter((id) => id !== undefined && id !== null)
        );

        const livePages = liveWp.pages
          .filter((p) => !seenWpIds.has(p.wp_id))
          .map((p) => ({
            document_id: `WP-PAGE-${p.wp_id}`,
            slug: p.slug,
            title: p.title,
            wp_id: p.wp_id,
            offering: "CMS Page",
            industry: "Website",
            action: p.status === "publish" ? "published" : p.status,
            link: p.link,
            content_type: "WordPress Page",
          }));

        const livePosts = liveWp.posts
          .filter((p) => !seenWpIds.has(p.wp_id))
          .map((p) => ({
            document_id: `WP-POST-${p.wp_id}`,
            slug: p.slug,
            title: p.title,
            wp_id: p.wp_id,
            offering: "CMS Post / Blog",
            industry: "All",
            action: p.status === "publish" ? "published" : p.status,
            link: p.link,
            content_type: "WordPress Post",
          }));

        return successResponse(res, {
          cmsRecords: [...staticCms, ...livePages],
          blogRecords: [...staticBlogs, ...livePosts],
          wordpressConfigured: Boolean(process.env.WORDPRESS_API_URL || liveWp.connected),
          wordpressConnected: liveWp.connected,
          liveWordpressCount: { posts: liveWp.posts.length, pages: liveWp.pages.length },
        });
      }
    }

    // ── 8. Knowledge Library ────────────────────────────────────────────────
    if (pathname === "/api/admin/knowledge-library" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "knowledge:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const extracted = readJsonReport("extracted_compliance_content.json", { documents: [] });
      const sources = readJsonReport("source_registry.json", { sources: [] });
      const syncRep = readJsonReport("synchronization_report.json", {});
      const verState = readJsonReport("versioning_state.json", { documents: [], versions: [] });
      const liveWp = await fetchLiveWordpressContent();

      const baseDocs = extracted.documents || [];
      const seenDocIds = new Set(baseDocs.map((d) => d.document_id).filter(Boolean));
      const wpDocs = [
        ...liveWp.pages.map((p) => ({
          document_id: `WP-PAGE-${p.wp_id}`,
          title: p.title,
          document_type: "WordPress Page",
          issuing_authority: "GOVENICS CMS",
          jurisdiction: "India",
          government_level: "Central",
          verification_status: p.status === "publish" ? "PUBLISHED" : "DRAFT",
          link: p.link,
        })),
        ...liveWp.posts.map((p) => ({
          document_id: `WP-POST-${p.wp_id}`,
          title: p.title,
          document_type: "WordPress Post",
          issuing_authority: "GOVENICS CMS",
          jurisdiction: "India",
          government_level: "Central",
          verification_status: p.status === "publish" ? "PUBLISHED" : "DRAFT",
          link: p.link,
        })),
      ].filter((d) => !seenDocIds.has(d.document_id));

      const baseSources = sources.sources || [];
      const hasCmsSource = baseSources.some((s) => String(s.source_url || s.url || "").includes("cms.govenics.com"));
      const mergedSources = hasCmsSource || !liveWp.connected
        ? baseSources
        : [
            ...baseSources,
            {
              source_id: "SRC-GOVENICS-CMS",
              name: "GOVENICS WordPress CMS",
              source_url: "https://cms.govenics.com",
              status: "active",
            },
          ];

      return successResponse(res, {
        documents: [...baseDocs, ...wpDocs],
        sources: mergedSources,
        syncReport: syncRep,
        versioning: verState,
        liveWordpressCount: { posts: liveWp.posts.length, pages: liveWp.pages.length },
      });
    }

    // ── 9. Compliance Knowledge Graph ───────────────────────────────────────
    if (pathname === "/api/admin/knowledge-graph" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "knowledge:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const kg = readJsonReport("knowledge_graph.json", { nodes: [], edges: [] });
      const liveWp = await fetchLiveWordpressContent();

      const nodes = [...(kg.nodes || [])];
      const edges = [...(kg.edges || [])];
      const nodeIds = new Set(nodes.map((n) => n.id));

      if (liveWp.posts.length > 0 || liveWp.pages.length > 0) {
        if (!nodeIds.has("CMS_GOVENICS")) {
          nodes.push({ id: "CMS_GOVENICS", type: "CMS_Platform", label: "GOVENICS WordPress CMS" });
          nodeIds.add("CMS_GOVENICS");
        }
        for (const p of liveWp.pages) {
          const nid = `WP_PAGE_${p.wp_id}`;
          if (!nodeIds.has(nid)) {
            nodes.push({ id: nid, type: "CMS_Page", label: p.title });
            nodeIds.add(nid);
            edges.push({ source: nid, target: "CMS_GOVENICS", relation: "PUBLISHED_IN_CMS" });
          }
        }
        for (const p of liveWp.posts) {
          const nid = `WP_POST_${p.wp_id}`;
          if (!nodeIds.has(nid)) {
            nodes.push({ id: nid, type: "CMS_Post", label: p.title });
            nodeIds.add(nid);
            edges.push({ source: nid, target: "CMS_GOVENICS", relation: "PUBLISHED_IN_CMS" });
          }
        }
      }

      return successResponse(res, { knowledgeGraph: { ...kg, nodes, edges } });
    }

    // ── 10. Agents & Workflows ──────────────────────────────────────────────
    if (pathname === "/api/admin/agents" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const workflowMap = readJsonReport("workflow_pipeline_map.json", { stages: [] });
      const syncRep = readJsonReport("synchronization_report.json", {});
      const [jobsRes, execRes] = await Promise.all([
        supabase.from("automation_jobs").select("*").order("job_name"),
        supabase.from("automation_execution_logs").select("*").order("started_at", { ascending: false }).limit(25),
      ]);
      return successResponse(res, {
        workflowMap,
        syncReport: syncRep,
        automationJobs: jobsRes.data || [],
        executionLogs: execRes.data || [],
      });
    }

    // ── 10a-1. Target Users & Organizations for Multi-Agent Worklist Generator ──
    if (pathname === "/api/admin/agents/target-users" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const targets = [];
      const seenKeys = new Set();

      // 1. Scan live Redis users + companies (authoritative source for govenics-compliance)
      try {
        const userKeys = typeof redis.keys === "function" ? await redis.keys("govenics:user:*").catch(() => []) : [];
        for (const uk of userKeys.slice(0, 60)) {
          if (uk.includes(":email:") || uk.includes(":preferred:")) continue;
          const uRaw = await redis.get(uk).catch(() => null);
          if (!uRaw) continue;
          const u = typeof uRaw === "string" ? JSON.parse(uRaw) : uRaw;
          if (!u || !u.userId) continue;
          const cid = u.companyId || u.userId;
          let comp = null;
          let setupState = null;
          const [cRaw, sRaw] = await Promise.all([
            redis.get(`govenics:company:${cid}`).catch(() => null),
            redis.get(`gov:setup:centre:${cid}`).catch(() => null),
          ]);
          if (cRaw) comp = typeof cRaw === "string" ? JSON.parse(cRaw) : cRaw;
          if (sRaw) setupState = typeof sRaw === "string" ? JSON.parse(sRaw) : sRaw;

          const dedupKey = `${u.email || u.userId}::${cid}`.toLowerCase();
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const setupCfg = setupState?.orgConfig || {};
          const setupCompleted = Boolean(setupState?.signedOffAt || setupState?.discoveryActivatedAt || Number(setupState?.readinessScore) >= 70);

          targets.push({
            userId: u.userId,
            fullName: u.fullName || u.preferredUserId || u.email || "User",
            email: u.email || "",
            designation: u.designation || "CCO",
            companyId: cid,
            companyName: setupCfg.legalName || comp?.companyName || u.companyName || "GOVENICS Organization",
            industrySector: setupCfg.industrySector || comp?.industrySector || u.industry || "Healthcare & Pharmaceuticals",
            subIndustry: setupCfg.subIndustry || comp?.subIndustry || "",
            country: setupCfg.country || comp?.country || "India",
            state: setupCfg.state || comp?.state || "Tamil Nadu",
            city: setupCfg.city || comp?.city || "",
            employeeCount: Number(setupCfg.employeeCount || comp?.employeeCount) || 50,
            businessRegistrationType: setupCfg.registrationType || comp?.businessRegistrationType || "Private Limited Company (Pvt Ltd)",
            setupCompleted,
            setupSignedOffAt: setupState?.signedOffAt || setupState?.discoveryActivatedAt || null,
            setupReadinessScore: Number(setupState?.readinessScore) || 0,
            configuredRolesCount: Array.isArray(setupState?.rolesRaci) ? setupState.rolesRaci.length : 0,
          });
        }
      } catch {
        // non-blocking
      }

      // 2. Fallback / supplement from Supabase registered_users if Redis scan returned few records
      try {
        const { data: regUsers } = await supabase
          .from("registered_users")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(40);
        for (const ru of regUsers || []) {
          const email = ru.business_email || ru.email || "";
          const cid = ru.company_id || ru.user_id || ru.id;
          const dedupKey = `${email || ru.id}::${cid}`.toLowerCase();
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);
          targets.push({
            userId: ru.user_id || ru.id,
            fullName: ru.full_name || email || "Registered User",
            email,
            designation: ru.designation || "CCO",
            companyId: cid,
            companyName: ru.company_name || "Enterprise Organization",
            industrySector: ru.industry_sector || "Healthcare & Pharmaceuticals",
            subIndustry: ru.sub_industry || "",
            country: ru.country || "India",
            state: ru.state_region || ru.state || "Tamil Nadu",
            city: ru.city || "",
            employeeCount: Number(ru.employee_count) || 50,
            businessRegistrationType: ru.registration_type || "Private Limited Company (Pvt Ltd)",
          });
        }
      } catch {
        // non-blocking
      }

      // Sort Setup-Completed organizations first so Admin immediately sees ready users
      targets.sort((a, b) => Number(Boolean(b.setupCompleted)) - Number(Boolean(a.setupCompleted)));

      return successResponse(res, { targets, templates: COMPLIANCE_WORKLIST_TEMPLATES });
    }

    // ── 10a-2. Run 5-Agent Compliance Worklist Generator -> Compliance App + Jira GV ──
    if (pathname === "/api/admin/agents/generate-worklist" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "agents:execute");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      try {
        const body = req.body || {};
        if (!body.companyName && !body.userId) {
          return errorResponse(res, 400, "Please select a target user/organization.");
        }

        const { url: sbUrl, secretKey: sbKey } = getSupabaseConfig();
        const result = await runComplianceWorklistAgents({
          redis,
          supabaseUrl: sbUrl,
          supabaseServiceKey: sbKey,
          targetUser: {
            userId: body.userId || `usr-${Date.now()}`,
            companyId: body.companyId || body.userId || `org-${Date.now()}`,
            fullName: body.fullName || "Compliance Owner",
            email: body.email || "",
            companyName: body.companyName || "GOVENICS Organization",
            industrySector: body.industrySector || "Healthcare & Pharmaceuticals",
            subIndustry: body.subIndustry || "",
            country: body.country || "India",
            state: body.state || "Tamil Nadu",
            city: body.city || "",
            employeeCount: Number(body.employeeCount) || 50,
            businessRegistrationType: body.businessRegistrationType || "Private Limited Company (Pvt Ltd)",
          },
          targetRole: body.targetRole || "CCO",
          templateId: body.templateId || "auto",
          jiraAssigneeEmail: body.jiraAssigneeEmail || "janegracy.int2027g3@gmail.com",
          actorEmail: auth.admin.email,
        });

        await logAdminActivity({
          adminId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "MULTI_AGENT_WORKLIST_GENERATED",
          module: "agents",
          result: "success",
          ipAddress: ip,
          description: `Generated ${result.worklist.length} role-scoped compliances for ${result.targetUser.fullName} (${result.targetUser.role}) @ ${result.companyName} (${result.targetUser.location}) -> Jira created: ${result.jiraSummary.createdCount}`,
        });

        return successResponse(res, result);
      } catch (err) {
        return errorResponse(res, 500, err?.message || "Failed to execute multi-agent compliance worklist generator.");
      }
    }

    // ── 10b. Automation Monitor (Moved from Compliance App) ─────────────────
    if (pathname === "/api/admin/automation/overview" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const EDGE_FUNCTIONS = [
        "govenics-sheets-sync",
        "govenics-lead-processor",
        "govenics-analytics-processor",
        "govenics-sync-monitor",
        "govenics-daily-automation",
        "govenics-weekly-automation",
        "govenics-monthly-automation",
        "govenics-automation-dispatcher",
      ];

      let jobs = [
        { job_name: "GOVENICS_DAILY_AUTOMATION", automation_type: "daily", cron_expression: "30 19 * * *", timezone: "Asia/Kolkata", is_enabled: true, last_run_at: null, next_run_at: null },
        { job_name: "GOVENICS_WEEKLY_AUTOMATION", automation_type: "weekly", cron_expression: "0 20 * * 0", timezone: "Asia/Kolkata", is_enabled: true, last_run_at: null, next_run_at: null },
        { job_name: "GOVENICS_MONTHLY_AUTOMATION", automation_type: "monthly", cron_expression: "30 20 * * *", timezone: "Asia/Kolkata", is_enabled: true, last_run_at: null, next_run_at: null },
      ];
      let executionLogs = [];
      let retryQueue = [];
      let reportLogs = [];

      if (supabase) {
        try {
          const [jobsRes, execRes, retryRes, repRes] = await Promise.all([
            supabase.from("automation_jobs").select("id, job_name, automation_type, cron_expression, timezone, is_enabled, last_run_at, next_run_at").order("job_name"),
            supabase.from("automation_execution_logs").select("execution_id, job_name, automation_type, execution_status, started_at, completed_at, duration_ms, records_processed, records_failed, error_message").order("started_at", { ascending: false }).limit(30),
            supabase.from("automation_retry_queue").select("id, execution_id, job_name, retry_count, retry_status, next_retry_at, last_error").order("created_at", { ascending: false }).limit(20),
            supabase.from("report_generation_logs").select("report_id, report_type, reporting_period, generation_status, generated_at, delivery_status").order("generated_at", { ascending: false }).limit(20),
          ]);
          if (!jobsRes.error && jobsRes.data?.length) jobs = jobsRes.data;
          if (!execRes.error && execRes.data) executionLogs = execRes.data;
          if (!retryRes.error && retryRes.data) retryQueue = retryRes.data;
          if (!repRes.error && repRes.data) reportLogs = repRes.data;
        } catch {
          // Tables may not be migrated yet; return defaults
        }
      }

      const successfulExecs = executionLogs.filter((e) => e.execution_status === "SUCCESS").length;
      const failedExecs = executionLogs.filter((e) => e.execution_status === "FAILED").length;
      const lastSuccessExec = executionLogs.find((e) => e.execution_status === "SUCCESS")?.completed_at || null;
      const sheetsConfigured = Boolean(process.env.GOOGLE_SHEETS_WEBHOOK_URL || process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);

      return successResponse(res, {
        overview: {
          totalEdgeFunctions: EDGE_FUNCTIONS.length,
          edgeFunctions: EDGE_FUNCTIONS,
          activeCronJobs: jobs.filter((j) => j.is_enabled).length,
          lastSuccessfulExecution: lastSuccessExec,
          nextScheduledExecution: jobs.find((j) => j.is_enabled)?.next_run_at || "01:00 AM IST (Daily)",
          totalExecutions: executionLogs.length,
          successfulExecutions: successfulExecs,
          failedExecutions: failedExecs,
        },
        jobs,
        executionLogs,
        retryQueue,
        reportLogs,
        syncMonitoring: {
          ok: sheetsConfigured,
          counts: {
            synced: successfulExecs,
            pending: retryQueue.filter((r) => r.retry_status === "PENDING").length,
            failed: failedExecs,
            exhausted: retryQueue.filter((r) => r.retry_status === "EXHAUSTED").length,
          },
        },
      });
    }

    if (pathname === "/api/admin/automation/toggle" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const { jobName, isEnabled } = body || {};
      if (!jobName || typeof isEnabled !== "boolean") {
        return errorResponse(res, 400, "jobName and boolean isEnabled are required.");
      }
      if (!supabase) return errorResponse(res, 503, "Supabase not configured.");
      const { data, error } = await supabase
        .from("automation_jobs")
        .update({ is_enabled: isEnabled, updated_at: new Date().toISOString() })
        .eq("job_name", jobName)
        .select()
        .single();
      if (error) return errorResponse(res, 500, error.message);
      return successResponse(res, { job: data, message: `Job ${jobName} ${isEnabled ? "enabled" : "disabled"}.` });
    }

    if (pathname === "/api/admin/automation/trigger" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const { automationType } = body || {};
      if (!["daily", "weekly", "monthly"].includes(automationType)) {
        return errorResponse(res, 400, "automationType must be daily, weekly, or monthly.");
      }
      const { url, secretKey } = getSupabaseConfig();
      if (!url || !secretKey) return errorResponse(res, 503, "Supabase Edge Function credentials not configured.");
      const resp = await fetch(`${url}/functions/v1/govenics-automation-dispatcher`, {
        method: "POST",
        headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ automation_type: automationType, force: true, triggeredBy: auth.admin?.email || "admin" }),
      });
      const result = await resp.json().catch(() => ({}));
      return successResponse(res, { triggered: resp.ok, status: resp.status, result, message: `${automationType} automation triggered.` });
    }

    if (pathname === "/api/admin/automation/retry" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "agents:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const { url, secretKey } = getSupabaseConfig();
      if (url && secretKey) {
        const resp = await fetch(`${url}/functions/v1/govenics-sync-monitor`, {
          method: "POST",
          headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ force: true, triggeredBy: auth.admin?.email || "admin" }),
        }).catch(() => null);
        const result = resp ? await resp.json().catch(() => ({})) : {};
        return successResponse(res, { action: "retry", result, message: "Failed sync retry dispatched." });
      }
      return successResponse(res, { action: "retry", message: "Retry request recorded." });
    }

    // ── 11. Roles & Permissions ─────────────────────────────────────────────
    if (pathname === "/api/admin/roles") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "roles:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const [rolesRes, permsRes, rpRes, adminsRes] = await Promise.all([
          supabase.from("admin_roles").select("*").order("role_code"),
          supabase.from("admin_permissions").select("*").order("module"),
          supabase.from("admin_role_permissions").select("*"),
          supabase.from("admin_profiles").select("id, email, full_name, role_code, status, must_change_password, last_login_at, created_at"),
        ]);
        return successResponse(res, {
          roles: rolesRes.data || [],
          permissions: permsRes.data || [],
          rolePermissions: rpRes.data || [],
          admins: adminsRes.data || [],
        });
      }
      if (req.method === "POST") {
        const auth = await verifyAdminRequest(req, "roles:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        if (auth.admin.roleCode !== "SUPER_ADMIN") {
          return errorResponse(res, 403, "Only SUPER_ADMIN can create administrator accounts.");
        }
        const { email, fullName, password, roleCode } = body;
        if (!email || !password || !roleCode) return errorResponse(res, 400, "email, password, and roleCode required.");
        const { data: roleRow } = await supabase.from("admin_roles").select("id").eq("role_code", roleCode).single();
        const passwordHash = await bcrypt.hash(password, 12);
        const { data, error } = await supabase
          .from("admin_profiles")
          .insert({
            email: email.toLowerCase().trim(),
            full_name: fullName || "GOVENICS Admin",
            password_hash: passwordHash,
            role_id: roleRow.id,
            role_code: roleCode,
            status: "ACTIVE",
            must_change_password: true,
          })
          .select("id, email, full_name, role_code, status")
          .single();
        if (error) return errorResponse(res, 500, error.message);
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "ADMIN_CREATED",
          module: "roles",
          recordId: data.id,
          ipAddress: ip,
          description: `Created admin ${data.email} with role ${roleCode}.`,
        });
        return successResponse(res, { admin: data }, 201);
      }
    }

    // ── 12. Integrations Health (6 Core Connectors · 100% Real Live Data, Zero Secrets) ──
    if (pathname === "/api/admin/integrations" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const { url: supabaseUrl } = getSupabaseConfig();
      const supabaseHost = supabaseUrl
        ? (() => {
            try {
              return new URL(supabaseUrl).host;
            } catch {
              return supabaseUrl;
            }
          })()
        : null;

      // 1. Live Supabase table counts + latency
      const sbStart = Date.now();
      const sbTableNames = [
        "registrations",
        "organisations",
        "leads",
        "consultation_requests",
        "traffic_analytics",
        "compliance_obligations",
        "compliance_cycles",
        "admin_activity_logs",
        "sync_jobs",
      ];

      const safeCount = async (table) => {
        try {
          const { count, error } = await supabase
            .from(table)
            .select("id", { count: "exact", head: true });
          if (error) return { table, count: null, error: error.message };
          return { table, count: count ?? 0, error: null };
        } catch (err) {
          return { table, count: null, error: err?.message || "query_error" };
        }
      };

      // Run all 6 live connector probes concurrently
      const GOVENICS_SHEET_ID = "1TxCoTbCSnPo6dCZyHoIb399x4P--ov677WgYDFUeErs";
      const GOVENICS_SHEET_URL = `https://docs.google.com/spreadsheets/d/${GOVENICS_SHEET_ID}/edit?usp=sharing`;
      const APPS_SCRIPT_WEBHOOK = (
        process.env.GOOGLE_SHEETS_URL ||
        process.env.ANALYTICS_SHEET_URL ||
        "https://script.google.com/macros/s/AKfycbwr2WjTDd7hft1gK_3GAHgfBjNOjSgtoOoR093PHHmJ6Egua7P6e79WA2_qLynuC0m3Qg/exec"
      ).trim();

      const fetchGvizSheet = async (sheetName, limitRows = 0) => {
        try {
          const enc = encodeURIComponent(sheetName);
          const tq = limitRows > 0 ? `&tq=${encodeURIComponent(`select * limit ${limitRows}`)}` : "";
          const r = await fetch(
            `https://docs.google.com/spreadsheets/d/${GOVENICS_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${enc}${tq}`,
            { signal: AbortSignal.timeout(8000) }
          );
          if (!r.ok) return null;
          const raw = await r.text();
          const jsonText = raw.replace(/^[^(]+\(/, "").replace(/\);?\s*$/, "");
          const parsed = JSON.parse(jsonText);
          const cols = (parsed?.table?.cols || []).map((c) => c.label || c.id || "");
          const rows = (parsed?.table?.rows || []).map((row) =>
            (row.c || []).map((cell) => (cell ? (cell.f ?? cell.v ?? "") : ""))
          );
          return { sheetName, cols, rows, rowCount: rows.length };
        } catch {
          return null;
        }
      };

      const KEY_SHEET_TABS = [
        "Traffic_Analytics",
        "User_Sessions",
        "App Tokens",
        "User_Logins",
        "Analytics_Email_Log",
        "Registered_Users",
        "LinkedIn Outreach Log",
        "LinkedIn Profile",
        "LinkedIn Analytics",
        "linkedin_lead",
        "ContactForm",
        "Chatbot_Leads",
        "Strategy_Session_Bookings",
        "Inbound_Leads",
        "Consultation_Requests",
        "Daily_Reports",
        "Weekly_Reports",
        "Monthly_Reports",
        "Course_Enquiries",
        "Partner_Applications",
        "Career_Applications",
      ];

      const [
        sbTableResults,
        syncJobsResult,
        linkedinLeadsResult,
        linkedinTrafficResult,
        redisProbe,
        cmsProbe,
        jiraLastTest,
        sheetsScriptProbe,
        sheetTabAudits,
      ] = await Promise.all([
        Promise.all(sbTableNames.map(safeCount)),
        // Google Sheets sync_jobs live telemetry
        (async () => {
          try {
            const { data, error } = await supabase
              .from("sync_jobs")
              .select("id, target_table, status, created_at, updated_at, last_error")
              .order("created_at", { ascending: false })
              .limit(200);
            if (error) return { rows: [], error: error.message };
            return { rows: data || [], error: null };
          } catch (err) {
            return { rows: [], error: err?.message || "sync_jobs_unavailable" };
          }
        })(),
        // LinkedIn-sourced leads from Supabase leads table
        (async () => {
          try {
            const { data, error } = await supabase
              .from("leads")
              .select("id, lead_source, status, created_at")
              .ilike("lead_source", "%linkedin%")
              .order("created_at", { ascending: false })
              .limit(200);
            if (error) return { rows: [], error: error.message };
            return { rows: data || [], error: null };
          } catch (err) {
            return { rows: [], error: err?.message || "leads_unavailable" };
          }
        })(),
        // LinkedIn referral visits from Supabase traffic_analytics table
        (async () => {
          try {
            const { data, error } = await supabase
              .from("traffic_analytics")
              .select("id, traffic_source, referrer, page_path, created_at")
              .or("traffic_source.ilike.%linkedin%,referrer.ilike.%linkedin%")
              .order("created_at", { ascending: false })
              .limit(500);
            if (error) return { rows: [], error: error.message };
            return { rows: data || [], error: null };
          } catch (err) {
            return { rows: [], error: err?.message || "traffic_unavailable" };
          }
        })(),
        // Upstash Redis live ping + real key namespace counts
        (async () => {
          const t0 = Date.now();
          let ok = false;
          let latencyMs = null;
          const namespaces = {
            users: 0,
            companies: 0,
            sessions: 0,
            setupProfiles: 0,
            periodicity: 0,
            checklists: 0,
          };
          let totalKeys = null;
          const isCloud = Boolean(
            process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
          );
          try {
            await redis.set("gov:admin:ping", "ok", { ex: 10 });
            ok = (await redis.get("gov:admin:ping")) === "ok";
            latencyMs = Date.now() - t0;

            if (ok && typeof redis.dbsize === "function") {
              totalKeys = await redis.dbsize().catch(() => null);
            }
            if (ok && typeof redis.keys === "function") {
              const [u, c, s, st, p, ch] = await Promise.all([
                redis.keys("govenics:user:*").catch(() => []),
                redis.keys("govenics:company:*").catch(() => []),
                redis.keys("govenics:session:*").catch(() => []),
                redis.keys("gov:setup:centre:*").catch(() => []),
                redis.keys("govenics:periodicity:*").catch(() => []),
                redis.keys("govenics:checklist:*").catch(() => []),
              ]);
              namespaces.users = Array.isArray(u) ? u.length : 0;
              namespaces.companies = Array.isArray(c) ? c.length : 0;
              namespaces.sessions = Array.isArray(s) ? s.length : 0;
              namespaces.setupProfiles = Array.isArray(st) ? st.length : 0;
              namespaces.periodicity = Array.isArray(p) ? p.length : 0;
              namespaces.checklists = Array.isArray(ch) ? ch.length : 0;
              if (totalKeys === null) {
                totalKeys = Object.values(namespaces).reduce((a, b) => a + b, 0);
              }
            }
          } catch {
            ok = false;
          }
          return {
            connected: ok,
            mode: isCloud ? "Upstash Cloud REST" : "In-Memory Fallback",
            latencyMs,
            totalKeys,
            namespaces,
          };
        })(),
        // WordPress CMS live fetch + latency
        (async () => {
          const t0 = Date.now();
          const wp = await fetchLiveWordpressContent();
          const latencyMs = Date.now() - t0;
          const allItems = [...(wp.posts || []), ...(wp.pages || [])].sort((a, b) =>
            String(b.modified || b.date || "").localeCompare(String(a.modified || a.date || ""))
          );
          const publishedCount = allItems.filter((item) => item.status === "publish").length;
          const draftCount = allItems.length - publishedCount;
          return {
            connected: wp.connected,
            siteUrl: "https://cms.govenics.com/",
            baseUrl: "https://cms.govenics.com/wp-json/wp/v2",
            adminUrl: "https://cms.govenics.com/wp-admin/",
            latencyMs,
            totalPosts: (wp.posts || []).length,
            totalPages: (wp.pages || []).length,
            publishedCount,
            draftCount,
            latestModifiedAt: allItems[0]?.modified || allItems[0]?.date || null,
            recentItems: allItems.slice(0, 6),
          };
        })(),
        // Jira last live test result from Redis
        (async () => {
          try {
            const jRaw = await redis.get("gov:admin:jira:last_test");
            return jRaw ? (typeof jRaw === "string" ? JSON.parse(jRaw) : jRaw) : null;
          } catch {
            return null;
          }
        })(),
        // Live Google Apps Script V8.0 Universal health probe
        (async () => {
          const t0 = Date.now();
          try {
            const r = await fetch(APPS_SCRIPT_WEBHOOK, {
              method: "GET",
              redirect: "follow",
              signal: AbortSignal.timeout(8000),
            });
            const latencyMs = Date.now() - t0;
            if (!r.ok) return { online: false, latencyMs, service: null, spreadsheetName: null, totalTabs: 0 };
            const data = await r.json().catch(() => null);
            return {
              online: data?.status === "online",
              latencyMs,
              service: data?.service || "Govenics Apps Script Webhook",
              spreadsheetId: data?.spreadsheet?.id || GOVENICS_SHEET_ID,
              spreadsheetName: data?.spreadsheet?.name || "GOVENICS_TRAFFIC_PROFILE",
              totalTabs: Array.isArray(data?.spreadsheet?.sheets) ? data.spreadsheet.sheets.length : 0,
            };
          } catch {
            return { online: false, latencyMs: Date.now() - t0, service: null, spreadsheetName: null, totalTabs: 0 };
          }
        })(),
        // Live row counts for key Google Sheet tabs (including LinkedIn Outreach Log)
        Promise.all(KEY_SHEET_TABS.map((tab) => fetchGvizSheet(tab))),
      ]);

      const sbLatencyMs = Date.now() - sbStart;
      const sbReachable = Boolean(supabaseUrl) && sbTableResults.some((t) => t.count !== null);
      const sbTables = sbTableResults.filter((t) => t.count !== null);
      const sbTotalRows = sbTables.reduce((acc, t) => acc + (t.count || 0), 0);

      // Aggregate Google Sheets tab audits + LinkedIn Outreach Log
      const tabAuditList = sheetTabAudits
        .filter(Boolean)
        .map((s) => ({
          name: s.sheetName,
          rows: s.rowCount,
          populated: s.rowCount > 1,
        }));
      const populatedTabsCount = tabAuditList.filter((t) => t.populated).length;
      const totalSheetRows = tabAuditList.reduce((acc, t) => acc + t.rows, 0);

      const liSheetData = sheetTabAudits.find((s) => s && s.sheetName === "LinkedIn Outreach Log");
      const liOutreachRows = (liSheetData?.rows || []).map((cells) => ({
        recordId: String(cells[0] || ""),
        fullName: String(cells[1] || ""),
        company: String(cells[2] || ""),
        linkedinUrl: String(cells[3] || ""),
        status: String(cells[4] || "UNKNOWN"),
        actionType: String(cells[5] || ""),
        performedBy: String(cells[6] || ""),
        timestamp: String(cells[9] || ""),
      })).filter((r) => r.recordId || r.fullName);

      // Parse live LinkedIn Profile & LinkedIn Analytics tabs from GOVENICS_TRAFFIC_PROFILE
      const parseSheetObjects = (sheetObj) => {
        if (!sheetObj || !Array.isArray(sheetObj.rows) || sheetObj.rows.length === 0) return [];
        const rawCols = Array.isArray(sheetObj.cols) ? sheetObj.cols : [];
        const hasHeaderLabels = rawCols.some((c) => c && !/^[A-Z]{1,2}$/.test(String(c).trim()));
        const headers = hasHeaderLabels
          ? rawCols.map((c) => String(c || "").trim())
          : (sheetObj.rows[0] || []).map((c) => String(c || "").trim());
        const dataRows = hasHeaderLabels ? sheetObj.rows : sheetObj.rows.slice(1);
        return dataRows
          .map((cells) => {
            const rec = {};
            headers.forEach((h, idx) => {
              if (h) rec[h] = cells[idx] ?? "";
            });
            return rec;
          })
          .filter((rec) => Object.values(rec).some((v) => String(v || "").trim() !== ""));
      };

      const liProfileSheet = sheetTabAudits.find((s) => s && s.sheetName === "LinkedIn Profile");
      const liProfileRecords = parseSheetObjects(liProfileSheet);
      const latestLiProfile = liProfileRecords.length > 0 ? liProfileRecords[liProfileRecords.length - 1] : null;

      const liAnalyticsSheet = sheetTabAudits.find((s) => s && s.sheetName === "LinkedIn Analytics");
      const liAnalyticsRecords = parseSheetObjects(liAnalyticsSheet).map((rec) => {
        const toNumOrNull = (v) => {
          if (v === "" || v === null || v === undefined) return null;
          const n = Number(String(v).replace(/,/g, "").trim());
          return Number.isFinite(n) ? n : null;
        };
        return {
          syncedAt: String(rec["Synced At"] || rec["Timestamp"] || ""),
          accountName: String(rec["Account Name"] || ""),
          memberId: String(rec["LinkedIn Member ID"] || rec["Member ID"] || ""),
          totalConnections: toNumOrNull(rec["Total Connections"]),
          postsCount: toNumOrNull(rec["Posts Count"] ?? rec["Posts Number"]),
          impressions: toNumOrNull(rec["Total Impressions"] ?? rec["Impressions"]),
          leads: toNumOrNull(rec["Total Leads"] ?? rec["Leads"]),
          profileViews: toNumOrNull(rec["Profile Views"]),
          engagementRate: String(rec["Engagement Rate"] || ""),
          dataSource: String(rec["Data Source"] || ""),
        };
      });
      const latestLiAnalytics = liAnalyticsRecords.length > 0 ? liAnalyticsRecords[liAnalyticsRecords.length - 1] : null;

      const liLeadSheet = sheetTabAudits.find((s) => s && s.sheetName === "linkedin_lead");
      const liLeadSheetCount = Math.max(0, (liLeadSheet?.rowCount || 0) - 1);

      const liOutreachStatusMap = new Map();
      const liCompanies = new Set();
      for (const row of liOutreachRows) {
        const st = row.status || "UNKNOWN";
        liOutreachStatusMap.set(st, (liOutreachStatusMap.get(st) || 0) + 1);
        if (row.company) liCompanies.add(row.company.trim().toLowerCase());
      }

      // Aggregate Google Sheets sync_jobs metrics
      const syncRows = syncJobsResult.rows || [];
      const completedSync = syncRows.filter((r) => ["completed", "synced", "success"].includes(String(r.status || "").toLowerCase())).length;
      const pendingSync = syncRows.filter((r) => String(r.status || "").toLowerCase() === "pending").length;
      const failedSync = syncRows.filter((r) => ["failed", "exhausted", "error"].includes(String(r.status || "").toLowerCase())).length;
      const totalSync = syncRows.length;
      const syncSuccessRate = totalSync > 0 ? Math.round((completedSync / totalSync) * 100) : null;
      const targetMap = new Map();
      for (const r of syncRows) {
        const key = r.target_table || "General";
        const cur = targetMap.get(key) || { target: key, total: 0, completed: 0, failed: 0, pending: 0 };
        cur.total += 1;
        const st = String(r.status || "").toLowerCase();
        if (["completed", "synced", "success"].includes(st)) cur.completed += 1;
        else if (["failed", "exhausted", "error"].includes(st)) cur.failed += 1;
        else cur.pending += 1;
        targetMap.set(key, cur);
      }
      const lastSyncedRow = syncRows.find((r) => ["completed", "synced", "success"].includes(String(r.status || "").toLowerCase()));
      const sheetsConnected = Boolean(sheetsScriptProbe.online);

      // Aggregate LinkedIn real metrics from Supabase
      const liLeads = linkedinLeadsResult.rows || [];
      const liVisits = linkedinTrafficResult.rows || [];
      const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const liVisits30d = liVisits.filter((v) => v.created_at && new Date(v.created_at).getTime() >= thirtyDaysAgoMs).length;
      const liStatusMap = new Map();
      for (const l of liLeads) {
        const st = l.status || "New";
        liStatusMap.set(st, (liStatusMap.get(st) || 0) + 1);
      }
      const linkedinProfileUrl = "https://www.linkedin.com/in/govenics-sm-manager/";

      const combinedLiLeads = Math.max(liLeads.length, liLeadSheetCount, latestLiAnalytics?.leads ?? 0);

      const integrations = [
        {
          key: "jira",
          name: "Jira Integration",
          category: "Issue & Compliance Automation",
          status: jiraLastTest?.connected ? "Connected" : jiraLastTest ? "Disconnected" : "Not Tested",
          health: jiraLastTest?.connected ? "Healthy" : jiraLastTest ? "Degraded" : "Pending",
          latencyMs: jiraLastTest?.responseTimeMs ?? null,
          endpoint: jiraLastTest?.jiraUrl || "https://isiwebadmin26.atlassian.net",
          details: jiraLastTest?.connected
            ? `Project: ${jiraLastTest.projectName || "Govenics"} (${jiraLastTest.projectKey || "GV"}) · ${jiraLastTest.responseTimeMs}ms`
            : jiraLastTest?.error || "Click Test Jira Connection to verify live status",
        },
        {
          key: "cms",
          name: "CMS Integration",
          category: "WordPress Knowledge & Blogs",
          status: cmsProbe.connected ? "Connected" : "Disconnected",
          health: cmsProbe.connected ? "Healthy" : "Degraded",
          latencyMs: cmsProbe.latencyMs,
          endpoint: cmsProbe.adminUrl,
          details: cmsProbe.connected
            ? `${cmsProbe.totalPosts} posts · ${cmsProbe.totalPages} pages · ${cmsProbe.latencyMs}ms`
            : "Unable to fetch live posts/pages from WordPress REST API",
        },
        {
          key: "redis",
          name: "Redis",
          category: "Upstash Cache & Sessions",
          status: redisProbe.connected ? "Connected" : "Disconnected",
          health: redisProbe.connected ? "Healthy" : "Degraded",
          latencyMs: redisProbe.latencyMs,
          endpoint: redisProbe.mode,
          details: redisProbe.connected
            ? `${redisProbe.mode} · ${redisProbe.totalKeys ?? 0} keys · ${redisProbe.latencyMs}ms`
            : "Redis ping failed",
        },
        {
          key: "google-sheets",
          name: "Google Sheet Integration",
          category: "GOVENICS_TRAFFIC_PROFILE Sync",
          status: sheetsConnected ? "Connected" : "Degraded",
          health: !sheetsConnected ? "Degraded" : failedSync > 0 ? "Degraded" : "Healthy",
          latencyMs: sheetsScriptProbe.latencyMs,
          endpoint: GOVENICS_SHEET_URL,
          details: `${sheetsScriptProbe.totalTabs || tabAuditList.length} tabs · ${populatedTabsCount}/${tabAuditList.length} active · ${totalSheetRows.toLocaleString("en-IN")} live rows`,
        },
        {
          key: "supabase",
          name: "Supabase Integration",
          category: "Primary PostgreSQL & Edge Functions",
          status: sbReachable ? "Connected" : "Disconnected",
          health: sbReachable ? "Healthy" : "Degraded",
          latencyMs: sbLatencyMs,
          endpoint: supabaseHost || "Not Configured",
          details: sbReachable
            ? `${sbTables.length} tables verified · ${sbTotalRows.toLocaleString("en-IN")} records · ${sbLatencyMs}ms`
            : "Supabase PostgreSQL unreachable",
        },
      ];

      return successResponse(res, {
        checkedAt: new Date().toISOString(),
        jiraStatus: jiraLastTest,
        integrations,
        details: {
          cms: cmsProbe,
          redis: redisProbe,
          linkedin: {
            profileUrl: linkedinProfileUrl,
            handle: "govenics-sm-manager",
            connectedProfile: latestLiProfile
              ? {
                  fullName: String(latestLiProfile["Full Name"] || ""),
                  email: String(latestLiProfile["Email"] || ""),
                  memberId: String(latestLiProfile["LinkedIn Member ID"] || ""),
                  profilePicture: String(latestLiProfile["Profile Picture"] || ""),
                  connectionStatus: String(latestLiProfile["Connection Status"] || "Connected"),
                  retrievedAt: String(latestLiProfile["Retrieved At"] || latestLiProfile["Timestamp"] || ""),
                  dataSource: String(latestLiProfile["Data Source"] || "LinkedIn OpenID Connect (/v2/userinfo)"),
                }
              : null,
            analytics: {
              totalConnections: latestLiAnalytics?.totalConnections ?? null,
              postsCount: latestLiAnalytics?.postsCount ?? null,
              impressions: latestLiAnalytics?.impressions ?? null,
              totalLeads: combinedLiLeads,
              sheetLeadsCount: liLeadSheetCount,
              supabaseLeadsCount: liLeads.length,
              profileViews: latestLiAnalytics?.profileViews ?? null,
              engagementRate: latestLiAnalytics?.engagementRate || null,
              syncedAt: latestLiAnalytics?.syncedAt || null,
              dataSource: latestLiAnalytics?.dataSource || null,
              history: liAnalyticsRecords.slice(-12),
            },
            totalLeads: combinedLiLeads,
            leadsByStatus: Array.from(liStatusMap.entries()).map(([status, count]) => ({ status, count })),
            latestLeadAt: liLeads[0]?.created_at || null,
            totalVisits: liVisits.length,
            visitsLast30d: liVisits30d,
            latestVisitAt: liVisits[0]?.created_at || null,
            outreachTotal: liOutreachRows.length,
            outreachCompanies: liCompanies.size,
            outreachByStatus: Array.from(liOutreachStatusMap.entries()).map(([status, count]) => ({ status, count })),
            recentOutreach: liOutreachRows.slice(-8).reverse(),
          },
          googleSheets: {
            configured: true,
            online: sheetsConnected,
            spreadsheetId: GOVENICS_SHEET_ID,
            spreadsheetUrl: GOVENICS_SHEET_URL,
            spreadsheetName: sheetsScriptProbe.spreadsheetName || "GOVENICS_TRAFFIC_PROFILE",
            serviceName: sheetsScriptProbe.service || "Govenics GRC Data Collection Engine",
            latencyMs: sheetsScriptProbe.latencyMs,
            totalTabs: sheetsScriptProbe.totalTabs || tabAuditList.length,
            populatedTabsCount,
            totalSheetRows,
            tabAudits: tabAuditList,
            totalJobs: totalSync,
            completedJobs: completedSync,
            pendingJobs: pendingSync,
            failedJobs: failedSync,
            successRate: syncSuccessRate,
            lastSyncedAt: lastSyncedRow?.updated_at || lastSyncedRow?.created_at || null,
            byTarget: Array.from(targetMap.values()),
            recentJobs: syncRows.slice(0, 8),
          },
          supabase: {
            connected: sbReachable,
            host: supabaseHost,
            latencyMs: sbLatencyMs,
            totalRows: sbTotalRows,
            tables: sbTables,
          },
        },
      });
    }

    // ── 12a. Replay Pending/Failed Google Sheets Outbox Jobs ────────────────
    if (pathname === "/api/admin/integrations/sheets-sync" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      try {
        const result = await retryPendingSyncJobs({ limit: 50, force: true });
        await logAdminActivity({
          adminId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "GOOGLE_SHEETS_SYNC_REPLAY",
          module: "integrations",
          result: "success",
          ipAddress: ip,
          description: `Replayed Google Sheets sync queue: processed=${result?.processed || 0}, synced=${result?.synced || 0}, failed=${result?.failed || 0}`,
        });
        return successResponse(res, { syncResult: result });
      } catch (err) {
        return errorResponse(res, 500, err?.message || "Failed to replay Google Sheets sync queue.");
      }
    }

    // ── 12a-2. Save Verified LinkedIn Analytics Snapshot to Google Sheets ────
    if (pathname === "/api/admin/integrations/linkedin-analytics" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      try {
        const body = req.body || {};
        const parseOptionalNonNegInt = (val) => {
          if (val === "" || val === null || val === undefined) return "";
          const n = Number(val);
          if (!Number.isFinite(n) || n < 0) return null;
          return Math.round(n);
        };

        const totalConnections = parseOptionalNonNegInt(body.totalConnections);
        const postsCount = parseOptionalNonNegInt(body.postsCount);
        const impressions = parseOptionalNonNegInt(body.impressions);
        const totalLeads = parseOptionalNonNegInt(body.totalLeads);
        const profileViews = parseOptionalNonNegInt(body.profileViews);

        if (
          totalConnections === null ||
          postsCount === null ||
          impressions === null ||
          totalLeads === null ||
          profileViews === null
        ) {
          return errorResponse(res, 400, "Numeric analytics metrics must be non-negative numbers.");
        }

        const APPS_SCRIPT_WEBHOOK = (
          process.env.GOOGLE_SHEETS_URL ||
          process.env.ANALYTICS_SHEET_URL ||
          "https://script.google.com/macros/s/AKfycbwr2WjTDd7hft1gK_3GAHgfBjNOjSgtoOoR093PHHmJ6Egua7P6e79WA2_qLynuC0m3Qg/exec"
        ).trim();

        const syncedAt = new Date().toISOString();
        const fields = {
          "Synced At": syncedAt,
          "Account Name": String(body.accountName || "Govenics SM Manager").trim(),
          "LinkedIn Member ID": String(body.memberId || "WbrEda2Xom").trim(),
          "Total Connections": totalConnections,
          "Posts Count": postsCount,
          "Total Impressions": impressions,
          "Total Leads": totalLeads,
          "Profile Views": profileViews,
          "Engagement Rate": String(body.engagementRate || "").trim(),
          "Data Source": "Verified Admin Snapshot (LinkedIn Analytics -> Google Sheets)",
        };

        const resp = await fetch(APPS_SCRIPT_WEBHOOK, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sheetName: "LinkedIn Analytics",
            fields,
          }),
          redirect: "follow",
          signal: AbortSignal.timeout(12000),
        });

        const text = await resp.text();
        if (!resp.ok) {
          return errorResponse(res, 502, `Google Sheets webhook returned HTTP ${resp.status}`);
        }
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          return errorResponse(res, 502, "Google Sheets webhook did not return valid JSON.");
        }
        if (parsed && parsed.success === false) {
          return errorResponse(res, 502, parsed.error || "Failed to append LinkedIn Analytics row.");
        }

        await logAdminActivity({
          adminId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "LINKEDIN_ANALYTICS_SNAPSHOT_SAVED",
          module: "integrations",
          result: "success",
          ipAddress: ip,
          description: `Saved LinkedIn Analytics to Google Sheet: connections=${totalConnections}, posts=${postsCount}, impressions=${impressions}, leads=${totalLeads}`,
        });

        return successResponse(res, { saved: true, sheet: "LinkedIn Analytics", record: fields });
      } catch (err) {
        return errorResponse(res, 500, err?.message || "Failed to save LinkedIn Analytics snapshot.");
      }
    }

    // ── 12b. Live Jira Connection Test via Supabase Edge Function ───────────
    if (pathname === "/api/admin/integrations/jira-test" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const { url, secretKey } = getSupabaseConfig();
      const fnUrl = `${(url || "https://zwlkdgtkyvqelgeurvnj.supabase.co").replace(/\/$/, "")}/functions/v1/jira-connection-test`;

      try {
        const headers = { "Content-Type": "application/json" };
        if (secretKey) {
          headers.apikey = secretKey;
          headers.Authorization = `Bearer ${secretKey}`;
        }

        const edgeRes = await fetch(fnUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(12000),
        });

        const payload = await edgeRes.json().catch(() => ({
          success: false,
          connected: false,
          error: `Edge Function returned HTTP ${edgeRes.status}`,
          errorCode: "EDGE_FUNCTION_ERROR",
          testedAt: new Date().toISOString(),
        }));

        const resultRecord = {
          connected: Boolean(edgeRes.ok && payload?.connected),
          jiraUrl: payload?.jiraUrl || "https://isiwebadmin26.atlassian.net",
          projectKey: payload?.projectKey || "GV",
          projectName: payload?.projectName || null,
          projectId: payload?.projectId || null,
          projectTypeKey: payload?.projectTypeKey || null,
          leadDisplayName: payload?.leadDisplayName || null,
          responseTimeMs: payload?.responseTimeMs ?? null,
          testedAt: payload?.testedAt || new Date().toISOString(),
          error: payload?.connected ? null : payload?.error || `HTTP ${edgeRes.status}`,
          errorCode: payload?.errorCode || null,
          httpStatus: payload?.httpStatus || edgeRes.status,
        };

        await redis.set("gov:admin:jira:last_test", JSON.stringify(resultRecord)).catch(() => {});

        await logAdminActivity({
          adminId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "JIRA_CONNECTION_TEST",
          module: "integrations",
          result: resultRecord.connected ? "success" : "failure",
          ipAddress: ip,
          description: resultRecord.connected
            ? `Jira connection verified: ${resultRecord.projectName} (${resultRecord.projectKey})`
            : `Jira connection failed: ${resultRecord.error}`,
        });

        return res.status(edgeRes.ok ? 200 : edgeRes.status).json({
          success: resultRecord.connected,
          jira: resultRecord,
          error: resultRecord.error,
        });
      } catch (err) {
        const failRecord = {
          connected: false,
          jiraUrl: "https://isiwebadmin26.atlassian.net",
          projectKey: "GV",
          projectName: null,
          testedAt: new Date().toISOString(),
          error: err?.message || "Failed to reach Supabase Edge Function.",
          errorCode: "NETWORK_ERROR",
        };
        await redis.set("gov:admin:jira:last_test", JSON.stringify(failRecord)).catch(() => {});
        return res.status(502).json({ success: false, jira: failRecord, error: failRecord.error });
      }
    }

    if (pathname === "/api/admin/integrations/jira-automation" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.Project_URL || "";
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.Secret_key || "";
      if (!supabaseUrl || !serviceKey) {
        return errorResponse(res, 500, "Supabase Edge Function configuration missing.");
      }

      const companyId = req.query?.companyId || undefined;
      const fnRes = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/jira-compliance-engine`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
        body: JSON.stringify({ action: "get_monitoring", companyId }),
      });
      const data = await fnRes.json().catch(() => ({}));
      if (!fnRes.ok) return errorResponse(res, fnRes.status || 502, data.error || "Failed to load Jira monitoring.");
      return res.status(200).json({ success: true, ...data });
    }

    if (pathname === "/api/admin/integrations/jira-sync" && req.method === "POST") {
      const auth = await verifyAdminRequest(req, "integrations:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);

      const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.Project_URL || "";
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.Secret_key || "";
      if (!supabaseUrl || !serviceKey) {
        return errorResponse(res, 500, "Supabase Edge Function configuration missing.");
      }

      const fnRes = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/jira-compliance-engine`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
        body: JSON.stringify({
          action: "sync_status",
          companyId: req.body?.companyId || undefined,
          actor: auth.admin?.email || "admin-portal",
        }),
      });
      const data = await fnRes.json().catch(() => ({}));
      if (!fnRes.ok) return errorResponse(res, fnRes.status || 502, data.error || "Jira sync failed.");
      return res.status(200).json({ success: true, ...data });
    }

    // ── 13. Activity & Audit Logs ───────────────────────────────────────────
    if (pathname === "/api/admin/audit-logs" && req.method === "GET") {
      const auth = await verifyAdminRequest(req, "audit_logs:view");
      if (!auth.ok) return errorResponse(res, auth.status, auth.error);
      const { data, error } = await supabase
        .from("admin_activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) return errorResponse(res, 500, error.message);
      return successResponse(res, { logs: data || [] });
    }

    // ── 14. Platform Settings ───────────────────────────────────────────────
    if (pathname === "/api/admin/settings") {
      if (req.method === "GET") {
        const auth = await verifyAdminRequest(req, "settings:view");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        const saved = await redis.get("gov:admin:platform_settings").catch(() => null);
        const settings = saved ? (typeof saved === "string" ? JSON.parse(saved) : saved) : {
          siteName: "GOVENICS GRC",
          siteUrl: "https://govenics.com",
          timezone: "Asia/Kolkata",
          sessionTimeoutMinutes: 30,
          enforceFirstLoginPasswordChange: true,
          excludeLocalhostAnalytics: true,
        };
        return successResponse(res, { settings });
      }
      if (req.method === "POST") {
        const auth = await verifyAdminRequest(req, "settings:manage");
        if (!auth.ok) return errorResponse(res, auth.status, auth.error);
        if (auth.admin.roleCode !== "SUPER_ADMIN") {
          return errorResponse(res, 403, "Only SUPER_ADMIN can modify critical platform settings.");
        }
        await redis.set("gov:admin:platform_settings", JSON.stringify(body));
        await logAdminActivity({
          adminUserId: auth.admin.id,
          adminEmail: auth.admin.email,
          action: "SETTINGS_UPDATED",
          module: "settings",
          ipAddress: ip,
          description: "Platform settings updated by SUPER_ADMIN.",
        });
        return successResponse(res, { settings: body, message: "Settings saved." });
      }
    }

    return errorResponse(res, 404, `Admin endpoint not found: ${pathname}`);
  } catch (err) {
    console.error("[admin/index] Error:", err);
    return errorResponse(res, 500, `Internal server error: ${err.message}`);
  }
}
