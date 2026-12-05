// api/_lib/admin/adminAuthService.js
// Server-side Super Admin Authentication, RBAC, Session Management, and Immutable Audit Logging

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { getSupabaseAdmin } from "../supabase.js";
import { redis } from "../redis.js";
import { signJwt, verifyJwt } from "../jwt.js";
import { checkRateLimit, syncSessionToGoogleSheet } from "../auth.js";

export const ADMIN_JWT_EXPIRY_SECONDS = 1800; // 30 minutes
const BCRYPT_ROUNDS = 12;
const ADMIN_SESSION_PREFIX = "gov:admin:session:";
const ADMIN_RESET_PREFIX = "gov:admin:reset:";

const DEFAULT_ROLE_PERMISSIONS = {
  SUPER_ADMIN: [
    "dashboard:view", "users:view", "users:manage", "applications:view", "applications:manage",
    "leads:view", "leads:manage", "consultations:view", "consultations:manage", "analytics:view",
    "content:view", "content:manage", "knowledge:view", "knowledge:approve",
    "agents:view", "agents:execute", "roles:view", "roles:manage",
    "integrations:view", "integrations:configure", "audit_logs:view", "settings:view", "settings:manage",
  ],
  ADMIN: [
    "dashboard:view", "users:view", "users:manage", "applications:view", "applications:manage",
    "leads:view", "leads:manage", "consultations:view", "consultations:manage", "analytics:view",
    "content:view", "content:manage", "knowledge:view", "knowledge:approve",
    "agents:view", "agents:execute", "roles:view", "integrations:view", "integrations:configure",
    "audit_logs:view", "settings:view",
  ],
  CONTENT_MANAGER: ["dashboard:view", "content:view", "content:manage", "knowledge:view"],
  LEAD_MANAGER: ["dashboard:view", "leads:view", "leads:manage", "consultations:view", "consultations:manage", "applications:view"],
  ANALYST: ["dashboard:view", "analytics:view", "leads:view", "knowledge:view"],
  COMPLIANCE_REVIEWER: ["dashboard:view", "knowledge:view", "knowledge:approve", "agents:view"],
  VIEWER: ["dashboard:view", "analytics:view", "knowledge:view"],
};

export function extractAdminToken(req) {
  const auth = req.headers?.authorization || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  const cookie = req.headers?.cookie || "";
  const match = cookie.match(/govenics_admin_jwt=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function logAdminActivity({
  adminUserId = null,
  adminEmail = "system",
  action,
  module,
  recordId = null,
  ipAddress = "unknown",
  result = "SUCCESS",
  description = "",
  metadata = {},
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    await supabase.from("admin_activity_logs").insert({
      activity_id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      admin_user_id: adminUserId,
      admin_email: adminEmail,
      action,
      module,
      record_id: recordId ? String(recordId) : null,
      ip_address: ipAddress,
      result,
      description,
      metadata,
    });
  } catch (err) {
    console.warn("[adminAuth] Audit log warning:", err.message);
  }
}

export async function ensureInitialSuperAdmin() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const email = (process.env.GOVENICS_SUPER_ADMIN_EMAIL || "admin@gmail.com").toLowerCase();
  const initialPassword = process.env.GOVENICS_SUPER_ADMIN_INITIAL_PASSWORD || "admin123";

  try {
    const { data: existing } = await supabase
      .from("admin_profiles")
      .select("id, email, role_code, status, must_change_password")
      .eq("email", email)
      .maybeSingle();

    if (existing) return existing;

    const { data: roleRow } = await supabase
      .from("admin_roles")
      .select("id")
      .eq("role_code", "SUPER_ADMIN")
      .maybeSingle();

    if (!roleRow) return null;

    let authUserId = null;
    try {
      const { data: created } = await supabase.auth.admin.createUser({
        email,
        password: initialPassword,
        email_confirm: true,
        user_metadata: { role: "SUPER_ADMIN", full_name: "GOVENICS Super Admin" },
      });
      authUserId = created?.user?.id || null;
    } catch { /* fallback if already exists in Supabase Auth */ }

    const passwordHash = await bcrypt.hash(initialPassword, BCRYPT_ROUNDS);
    const { data: inserted } = await supabase
      .from("admin_profiles")
      .insert({
        auth_user_id: authUserId,
        email,
        full_name: "GOVENICS Super Admin",
        password_hash: passwordHash,
        role_id: roleRow.id,
        role_code: "SUPER_ADMIN",
        status: "ACTIVE",
        must_change_password: true,
      })
      .select("id, email, role_code, status, must_change_password")
      .single();

    return inserted || null;
  } catch {
    return null;
  }
}

export async function getPermissionsForRole(roleCode) {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data: roleRow } = await supabase
        .from("admin_roles")
        .select("id")
        .eq("role_code", roleCode)
        .maybeSingle();
      if (roleRow) {
        const { data: rpRows } = await supabase
          .from("admin_role_permissions")
          .select("admin_permissions(permission_code)")
          .eq("role_id", roleRow.id);
        if (rpRows && rpRows.length > 0) {
          return rpRows.map((r) => r.admin_permissions?.permission_code).filter(Boolean);
        }
      }
    } catch { /* fallback */ }
  }
  return DEFAULT_ROLE_PERMISSIONS[roleCode] || [];
}

export async function adminLogin(emailInput, password, ip = "unknown", userAgent = "") {
  const email = String(emailInput || "").trim().toLowerCase();
  if (!email || !password) {
    return { ok: false, status: 400, error: "Email and password are required." };
  }

  const allowed = await checkRateLimit(`admin:login:${ip}:${email}`, 10, 300);
  if (!allowed) {
    return { ok: false, status: 429, error: "Too many login attempts. Please try again in 5 minutes." };
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, status: 503, error: "Supabase is not configured." };
  }

  // Ensure initial Super Admin exists idempotently on first login attempt
  if (email === (process.env.GOVENICS_SUPER_ADMIN_EMAIL || "admin@gmail.com").toLowerCase()) {
    await ensureInitialSuperAdmin();
  }

  const { data: admin, error } = await supabase
    .from("admin_profiles")
    .select("*")
    .eq("email", email)
    .maybeSingle();

  if (error || !admin) {
    await logAdminActivity({
      adminEmail: email,
      action: "ADMIN_LOGIN_FAILED",
      module: "auth",
      ipAddress: ip,
      result: "FAILURE",
      description: "Login attempt for non-admin or unknown account.",
    });
    return { ok: false, status: 401, error: "Invalid administrator credentials." };
  }

  if (admin.status !== "ACTIVE") {
    await logAdminActivity({
      adminUserId: admin.id,
      adminEmail: email,
      action: "ADMIN_LOGIN_DENIED",
      module: "auth",
      ipAddress: ip,
      result: "DENIED",
      description: "Suspended administrator attempted login.",
    });
    return { ok: false, status: 403, error: "Administrator account is suspended." };
  }

  if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
    return { ok: false, status: 423, error: "Account temporarily locked due to repeated failed attempts." };
  }

  const valid = await bcrypt.compare(password, admin.password_hash);
  if (!valid) {
    const fails = (admin.failed_login_attempts || 0) + 1;
    const lockedUntil = fails >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
    await supabase
      .from("admin_profiles")
      .update({ failed_login_attempts: fails, locked_until: lockedUntil })
      .eq("id", admin.id);

    await logAdminActivity({
      adminUserId: admin.id,
      adminEmail: email,
      action: "ADMIN_LOGIN_FAILED",
      module: "auth",
      ipAddress: ip,
      result: "FAILURE",
      description: `Invalid password (attempt ${fails}).`,
    });
    return { ok: false, status: 401, error: "Invalid administrator credentials." };
  }

  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ADMIN_JWT_EXPIRY_SECONDS * 1000).toISOString();
  const sessionId = `ADM-${uuidv4()}`;

  await supabase
    .from("admin_profiles")
    .update({ failed_login_attempts: 0, locked_until: null, last_login_at: nowIso })
    .eq("id", admin.id);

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

  const sessionRecord = {
    sessionId,
    userId: admin.id,
    preferredUserId: admin.id,
    email: admin.email,
    fullName: admin.full_name,
    companyName: "GOVENICS Super Admin",
    roleCode: admin.role_code,
    authProvider: `Admin Portal (${admin.role_code})`,
    tokenType: "Admin Bearer JWT",
    maskedToken: `${jwt.slice(0, 14)}...${jwt.slice(-8)}`,
    status: "Active",
    ip,
    userAgent,
    createdAt: nowIso,
    lastActive: nowIso,
    expiresAt,
  };

  try {
    await redis.setex(`${ADMIN_SESSION_PREFIX}${sessionId}`, ADMIN_JWT_EXPIRY_SECONDS, JSON.stringify(sessionRecord));
  } catch { /* fallback */ }

  syncSessionToGoogleSheet(sessionRecord).catch(() => {});

  const permissions = await getPermissionsForRole(admin.role_code);
  await logAdminActivity({
    adminUserId: admin.id,
    adminEmail: admin.email,
    action: "ADMIN_LOGIN_SUCCESS",
    module: "auth",
    recordId: sessionId,
    ipAddress: ip,
    result: "SUCCESS",
    description: `Administrator logged in (${admin.role_code}).`,
  });

  return {
    ok: true,
    status: 200,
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
      lastLoginAt: nowIso,
    },
    permissions,
  };
}

export async function verifyAdminRequest(req, requiredPermission = null) {
  const token = extractAdminToken(req);
  if (!token) return { ok: false, status: 401, error: "Admin authentication required." };

  const verified = verifyJwt(token);
  if (!verified.valid || !verified.payload?.isAdmin) {
    return { ok: false, status: 401, error: "Invalid or expired admin session." };
  }

  const { adminId, sessionId, roleCode } = verified.payload;

  // Verify session has not been revoked in Redis
  try {
    const raw = await redis.get(`${ADMIN_SESSION_PREFIX}${sessionId}`);
    if (raw) {
      const sess = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (sess.status === "Revoked") {
        return { ok: false, status: 401, error: "Admin session has been revoked." };
      }
      sess.lastActive = new Date().toISOString();
      await redis.setex(`${ADMIN_SESSION_PREFIX}${sessionId}`, ADMIN_JWT_EXPIRY_SECONDS, JSON.stringify(sess));
    }
  } catch { /* fallback if Redis unavailable */ }

  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, status: 503, error: "Supabase not configured." };

  const { data: admin } = await supabase
    .from("admin_profiles")
    .select("id, auth_user_id, email, full_name, role_code, status, must_change_password, last_login_at")
    .eq("id", adminId)
    .maybeSingle();

  if (!admin || admin.status !== "ACTIVE") {
    return { ok: false, status: 403, error: "Administrator account is inactive or missing." };
  }

  const permissions = await getPermissionsForRole(admin.role_code || roleCode);
  if (requiredPermission && admin.role_code !== "SUPER_ADMIN" && !permissions.includes(requiredPermission)) {
    return { ok: false, status: 403, error: `Missing permission: ${requiredPermission}` };
  }

  return {
    ok: true,
    sessionId,
    admin: {
      id: admin.id,
      authUserId: admin.auth_user_id,
      email: admin.email,
      fullName: admin.full_name,
      roleCode: admin.role_code,
      status: admin.status,
      mustChangePassword: Boolean(admin.must_change_password),
      lastLoginAt: admin.last_login_at,
    },
    permissions,
  };
}

export async function adminLogout(sessionId, admin, ip = "unknown") {
  if (sessionId) {
    try {
      const raw = await redis.get(`${ADMIN_SESSION_PREFIX}${sessionId}`);
      if (raw) {
        const sess = typeof raw === "string" ? JSON.parse(raw) : raw;
        sess.status = "Revoked";
        sess.revokedAt = new Date().toISOString();
        sess.revokedReason = "Admin Logout";
        syncSessionToGoogleSheet(sess).catch(() => {});
      }
      await redis.del(`${ADMIN_SESSION_PREFIX}${sessionId}`);
    } catch { /* ignore */ }
  }
  if (admin) {
    await logAdminActivity({
      adminUserId: admin.id,
      adminEmail: admin.email,
      action: "ADMIN_LOGOUT",
      module: "auth",
      recordId: sessionId,
      ipAddress: ip,
      result: "SUCCESS",
      description: "Administrator logged out and session invalidated.",
    });
  }
}

export async function changeAdminPassword(admin, currentPassword, newPassword, ip = "unknown") {
  if (!newPassword || newPassword.length < 8) {
    return { ok: false, status: 400, error: "New password must be at least 8 characters." };
  }
  const supabase = getSupabaseAdmin();
  const { data: profile } = await supabase.from("admin_profiles").select("*").eq("id", admin.id).single();

  if (currentPassword) {
    const match = await bcrypt.compare(currentPassword, profile.password_hash);
    if (!match) return { ok: false, status: 401, error: "Current password is incorrect." };
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await supabase
    .from("admin_profiles")
    .update({ password_hash: newHash, must_change_password: false })
    .eq("id", admin.id);

  if (profile.auth_user_id) {
    try {
      await supabase.auth.admin.updateUserById(profile.auth_user_id, { password: newPassword });
    } catch { /* non-fatal */ }
  }

  await logAdminActivity({
    adminUserId: admin.id,
    adminEmail: admin.email,
    action: "ADMIN_PASSWORD_CHANGED",
    module: "auth",
    recordId: admin.id,
    ipAddress: ip,
    result: "SUCCESS",
    description: "Administrator updated password.",
  });

  return { ok: true, status: 200 };
}

export async function createPasswordResetToken(emailInput, ip = "unknown") {
  const email = String(emailInput || "").trim().toLowerCase();
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, status: 503, error: "Supabase not configured." };

  const { data: admin } = await supabase.from("admin_profiles").select("id, email").eq("email", email).maybeSingle();
  if (!admin) {
    return { ok: true, status: 200, message: "If that admin email exists, a reset token has been generated." };
  }

  const resetToken = crypto.randomBytes(24).toString("hex");
  await redis.setex(`${ADMIN_RESET_PREFIX}${resetToken}`, 900, JSON.stringify({ adminId: admin.id, email: admin.email }));

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  let emailSent = false;
  if (resendKey) {
    try {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.GOVENICS_FROM_EMAIL || "GOVENICS GRC <onboarding@resend.dev>",
          to: [admin.email],
          subject: "GOVENICS Admin Password Reset",
          html: `<p>Your 15-minute password reset code is: <code>${resetToken}</code></p>`,
        }),
      });
      emailSent = resp.ok;
    } catch { /* non-fatal */ }
  }

  await logAdminActivity({
    adminUserId: admin.id,
    adminEmail: admin.email,
    action: "ADMIN_PASSWORD_RESET_REQUESTED",
    module: "auth",
    ipAddress: ip,
    result: "SUCCESS",
    description: `Reset token generated (emailSent=${emailSent}).`,
  });

  return {
    ok: true,
    status: 200,
    emailSent,
    message: emailSent
      ? "Password reset code sent to your administrator email."
      : "Reset token generated in Redis (configure RESEND_API_KEY for email delivery).",
  };
}

export async function resetAdminPasswordWithToken(token, newPassword, ip = "unknown") {
  if (!token || !newPassword || newPassword.length < 8) {
    return { ok: false, status: 400, error: "Valid reset token and 8+ character password required." };
  }
  const raw = await redis.get(`${ADMIN_RESET_PREFIX}${token.trim()}`);
  if (!raw) return { ok: false, status: 400, error: "Reset token is invalid or expired." };

  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  await redis.del(`${ADMIN_RESET_PREFIX}${token.trim()}`);

  const supabase = getSupabaseAdmin();
  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await supabase
    .from("admin_profiles")
    .update({ password_hash: newHash, must_change_password: false, failed_login_attempts: 0, locked_until: null })
    .eq("id", parsed.adminId);

  await logAdminActivity({
    adminUserId: parsed.adminId,
    adminEmail: parsed.email,
    action: "ADMIN_PASSWORD_RESET_COMPLETED",
    module: "auth",
    ipAddress: ip,
    result: "SUCCESS",
    description: "Administrator password reset completed.",
  });

  return { ok: true, status: 200, message: "Password reset successfully. You may now sign in." };
}
