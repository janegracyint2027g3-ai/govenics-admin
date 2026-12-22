// api/_lib/dualStorageService.js
// Centralized Dual-Write & Outbox Synchronization Service (Supabase PostgreSQL Primary + Google Sheets Sync)
// NEVER import this file in frontend code.

import crypto from "crypto";
import { getSupabaseAdmin } from "./supabase.js";
import { redis } from "./redis.js";

const MAX_RETRY_ATTEMPTS = 5;
const BASE_BACKOFF_SECONDS = 30;
const MAX_BACKOFF_SECONDS = 3600;
const ANALYTICS_QUEUE_KEY = "dual:analytics_sheets_queue";
const FALLBACK_STATS_KEY = "dual:sync_fallback_stats";
const ANALYTICS_BATCH_THRESHOLD = 10;

// In-memory fallback queue when Redis/sync_jobs is temporarily unavailable
const memoryAnalyticsQueue = [];

export const WORKSHEET_TO_TABLE = {
  ContactForm: "leads",
  Inbound_Leads: "leads",
  Google_Ad_Leads: "leads",
  youtube_lead: "leads",
  linkedin_lead: "leads",
  Consultation_Requests: "consultation_requests",
  Strategy_Session_Bookings: "strategy_sessions",
  Course_Enquiries: "course_enquiries",
  Career_Applications: "career_applications",
  Partner_Applications: "partner_applications",
  Chatbot_Leads: "chatbot_leads",
  Registered_Users: "registrations",
  User_Logins: "user_logins",
  User_Sessions: "user_sessions",
  "User Sessions": "user_sessions",
  App_Tokens: "app_tokens",
  "App Tokens": "app_tokens",
  "LinkedIn Outreach Log": "leads",
  Estimator_Calculations: "estimator_calculations",
  Exit_Intent_Feedback: "exit_intent_feedback",
  Traffic_Analytics: "traffic_analytics",
  Behavior_Metrics: "behavioral_metrics",
  User_Behavior: "behavioral_metrics",
  Engagement_Metrics: "behavioral_metrics",
  Daily_Reports: "daily_reports",
  Weekly_Reports: "weekly_reports",
  Monthly_Reports: "monthly_reports",
  Database_Summary: "database_summary",
  Analytics_Email_Log: "automation_logs",
};

const TABLE_DEFAULT_WORKSHEET = {
  leads: "Inbound_Leads",
  consultation_requests: "Consultation_Requests",
  strategy_sessions: "Strategy_Session_Bookings",
  course_enquiries: "Course_Enquiries",
  career_applications: "Career_Applications",
  partner_applications: "Partner_Applications",
  chatbot_leads: "Chatbot_Leads",
  registrations: "Registered_Users",
  user_logins: "User_Logins",
  user_sessions: "User_Sessions",
  app_tokens: "App Tokens",
  estimator_calculations: "Estimator_Calculations",
  exit_intent_feedback: "Exit_Intent_Feedback",
  traffic_analytics: "Traffic_Analytics",
  behavioral_metrics: "Behavior_Metrics",
  daily_reports: "Daily_Reports",
  weekly_reports: "Weekly_Reports",
  monthly_reports: "Monthly_Reports",
  database_summary: "Database_Summary",
  automation_logs: "Analytics_Email_Log",
};

export function resolveTarget(targetName) {
  if (!targetName) {
    return { supabaseTable: "leads", worksheetName: "Inbound_Leads" };
  }
  if (WORKSHEET_TO_TABLE[targetName]) {
    return { supabaseTable: WORKSHEET_TO_TABLE[targetName], worksheetName: targetName };
  }
  const normalized = String(targetName).trim();
  if (TABLE_DEFAULT_WORKSHEET[normalized]) {
    return { supabaseTable: normalized, worksheetName: TABLE_DEFAULT_WORKSHEET[normalized] };
  }
  // Case-insensitive match
  const wsKey = Object.keys(WORKSHEET_TO_TABLE).find(
    (k) => k.toLowerCase() === normalized.toLowerCase()
  );
  if (wsKey) {
    return { supabaseTable: WORKSHEET_TO_TABLE[wsKey], worksheetName: wsKey };
  }
  return { supabaseTable: "leads", worksheetName: "Inbound_Leads" };
}

const DEFAULT_GOOGLE_SHEETS_WEBHOOK =
  "https://script.google.com/macros/s/AKfycbwr2WjTDd7hft1gK_3GAHgfBjNOjSgtoOoR093PHHmJ6Egua7P6e79WA2_qLynuC0m3Qg/exec";

function getGoogleSheetsUrl() {
  return (
    process.env.GOOGLE_SHEETS_URL ||
    process.env.ANALYTICS_SHEET_URL ||
    process.env.VITE_TELEMETRY_WEBHOOK_URL ||
    DEFAULT_GOOGLE_SHEETS_WEBHOOK
  ).trim();
}

function sanitizeErrorMessage(err) {
  const msg = typeof err === "string" ? err : err?.message || "Unknown synchronization error";
  // Strip any accidental URL query tokens or bearer strings
  return msg
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/apikey[=:]\s*[A-Za-z0-9._-]+/gi, "apikey=[REDACTED]")
    .slice(0, 500);
}

export function buildSheetPayload(worksheetName, recordId, supabaseRow, rawBody = {}) {
  const ts = supabaseRow.source_timestamp || new Date().toISOString();
  const base = {
    sheetName: worksheetName,
    table: worksheetName,
    "Record ID": recordId,
    source_record_id: recordId,
    "Sync Source": "supabase",
    Timestamp: ts,
  };

  switch (worksheetName) {
    case "ContactForm":
    case "Inbound_Leads":
      return {
        ...base,
        "Full Name": supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Phone: supabaseRow.phone || "",
        Company: supabaseRow.company || "",
        Industry: supabaseRow.industry || "",
        "Company Size": supabaseRow.company_size || "",
        Requirement: supabaseRow.requirement || "",
        "Advisory Scope": supabaseRow.advisory_scope || "",
        "Preferred Date": supabaseRow.preferred_date || "",
        "Lead Source": supabaseRow.lead_source || "Website",
        "Source Page": supabaseRow.source_page || "",
        "UTM Source": supabaseRow.utm_source || "",
        "UTM Medium": supabaseRow.utm_medium || "",
        "UTM Campaign": supabaseRow.utm_campaign || "",
        "IP Location": supabaseRow.ip_location || "",
        "IP Address": supabaseRow.ip_address || "",
        Status: supabaseRow.status || "New",
      };

    case "Consultation_Requests":
      return {
        ...base,
        "Full Name": supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Phone: supabaseRow.phone || "",
        Company: supabaseRow.company || "",
        Industry: supabaseRow.industry || "",
        "Company Size": supabaseRow.company_size || "",
        Offerings: supabaseRow.offerings || "",
        "Functional Areas": supabaseRow.functional_areas || "",
        "Audit Scope": supabaseRow.audit_scope || "",
        Timeline: supabaseRow.timeline || "",
        Message: supabaseRow.message || "",
        "Lead Source": supabaseRow.lead_source || "Schedule GRC Audit Form",
        "Lead Status": supabaseRow.status || "New",
      };

    case "Strategy_Session_Bookings":
      return {
        ...base,
        "Booking Reference": supabaseRow.booking_reference || "",
        "Full Name": supabaseRow.full_name || "Unknown",
        "Business Email": supabaseRow.business_email || "",
        Company: supabaseRow.company || "",
        "Job Title": supabaseRow.job_title || "",
        Phone: supabaseRow.phone || "",
        Industry: supabaseRow.industry || "",
        "Area of Interest": supabaseRow.area_of_interest || "",
        "Business Objective": supabaseRow.business_objective || "",
        "Preferred Date": supabaseRow.preferred_date || "",
        "Time Slot": supabaseRow.time_slot || "",
        "Time Zone": supabaseRow.time_zone || "IST (UTC+5:30)",
        "Duration (min)": supabaseRow.duration_minutes || 30,
        "Meeting Format": supabaseRow.meeting_format || "",
        "Video Call Link": supabaseRow.video_call_link || "",
        "Booking Status": supabaseRow.booking_status || "Confirmed",
        Source: supabaseRow.lead_source || "Book a Strategy Session",
      };

    case "Course_Enquiries":
      return {
        ...base,
        "Full Name": supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Phone: supabaseRow.phone || "",
        Organization: supabaseRow.organization || "",
        Role: supabaseRow.role || "",
        "Program / Course": supabaseRow.course_name || "",
        "Experience Level": supabaseRow.experience_level || "",
        "Learning Goal": supabaseRow.learning_goal || "",
        Message: supabaseRow.message || "",
        Status: supabaseRow.status || "New",
      };

    case "Career_Applications":
      return {
        ...base,
        Role: supabaseRow.role || "Applicant",
        Name: supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Phone: supabaseRow.phone || "",
        Experience: supabaseRow.experience || "",
        Portfolio_URL: supabaseRow.portfolio_url || "",
        Resume_Filename: supabaseRow.resume_filename || "",
        Cover_Note: supabaseRow.cover_note || "",
        Status: supabaseRow.status || "Received",
      };

    case "Partner_Applications":
      return {
        ...base,
        "Full Name": supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Company: supabaseRow.company || "",
        "Partnership Type": supabaseRow.partnership_type || "",
        Phone: supabaseRow.phone || "",
        Location: supabaseRow.country_or_location || "",
        "Coverage Scope": supabaseRow.coverage_scope || "",
        Message: supabaseRow.message || "",
        Status: supabaseRow.status || "New",
      };

    case "Chatbot_Leads":
      return {
        ...base,
        Name: supabaseRow.full_name || "Unknown",
        Email: supabaseRow.email || "",
        Phone: supabaseRow.phone || "",
        Topic: supabaseRow.topic || "",
        Discussion_Summary: supabaseRow.discussion_summary || "",
        "Lead Source": supabaseRow.lead_source || "GRC Chatbot",
        Status: supabaseRow.status || "New",
      };

    case "Exit_Intent_Feedback":
      return {
        ...base,
        Feedback_Type: supabaseRow.feedback_type || "",
        Offer_Requested: supabaseRow.offer_requested || "",
        Comments: supabaseRow.comments || "",
        "Page URL": supabaseRow.page_url || "",
      };

    case "Estimator_Calculations":
      return {
        ...base,
        Employee_Range: supabaseRow.employee_range || "",
        State_Coverage: supabaseRow.state_coverage || "",
        Selected_Modules: supabaseRow.selected_modules || "",
        AI_Slabs: supabaseRow.ai_slabs || "",
        Est_Monthly_Liability: supabaseRow.est_monthly_liability || "",
        "User Email": supabaseRow.user_email || "",
        Phone: supabaseRow.phone || "",
      };

    case "Registered_Users":
      return {
        ...base,
        "User ID": supabaseRow.user_id || "",
        "Full Name": supabaseRow.full_name || "Unknown",
        "Business Email": supabaseRow.business_email || "",
        "Mobile Number": supabaseRow.mobile_number || "",
        "Company Name": supabaseRow.company_name || "",
        "Official Website": supabaseRow.official_website || "—",
        Country: supabaseRow.country || "",
        "State / Region": supabaseRow.state_region || "—",
        City: supabaseRow.city || "—",
        "Industry Sector": supabaseRow.industry_sector || "",
        "Sub-Industry": supabaseRow.sub_industry || "—",
        "Company Size": supabaseRow.company_size || "",
        "Registration Type": supabaseRow.registration_type || "—",
        "Business Operations": supabaseRow.business_operations || "",
        "Registration Status": supabaseRow.registration_status || "Active",
        "IP Address": supabaseRow.ip_address || "",
        "User Agent": supabaseRow.user_agent || "",
      };

    case "User_Logins":
      return {
        ...base,
        "User ID": supabaseRow.user_id || "",
        Email: supabaseRow.email || "",
        "Full Name": supabaseRow.full_name || "",
        Company: supabaseRow.company || "N/A",
        "Auth Provider": supabaseRow.auth_provider || "Direct Password Auth (JWT 30m)",
        Login_Status: supabaseRow.login_status || "Success",
        Action: supabaseRow.action || "LOGIN",
        "Session ID": supabaseRow.session_id || "",
        "Token Type": supabaseRow.token_type || "Bearer JWT",
        "IP Location": supabaseRow.ip_location || "",
        "IP Address": supabaseRow.ip_address || "",
        "User Agent": supabaseRow.user_agent || "",
      };

    case "User_Sessions":
      return {
        ...base,
        "Session ID": supabaseRow.session_id || recordId,
        "User ID": supabaseRow.user_id || "",
        Email: supabaseRow.email || "",
        "Full Name": supabaseRow.full_name || "",
        Company: supabaseRow.company || "",
        "Auth Provider": supabaseRow.auth_provider || "",
        "Token Type": supabaseRow.token_type || "Bearer JWT",
        "Masked Token": supabaseRow.masked_token || "N/A",
        Status: supabaseRow.status || "Active",
        "IP Address": supabaseRow.ip_address || "",
        "User Agent": supabaseRow.user_agent || "",
        "Created At": supabaseRow.source_timestamp || ts,
        "Last Active": supabaseRow.last_active || ts,
        "Expires At": supabaseRow.expires_at || "",
        "Revoked At": supabaseRow.revoked_at || "",
        "Revoked Reason": supabaseRow.revoked_reason || "",
        "Sync Timestamp": new Date().toISOString(),
      };

    case "Traffic_Analytics":
      return {
        ...base,
        sessionId: supabaseRow.session_id || "",
        visitorId: supabaseRow.visitor_id || "",
        pagePath: supabaseRow.page_path || "",
        pageTitle: supabaseRow.page_title || "",
        referrer: supabaseRow.referrer || "",
        trafficSource: supabaseRow.traffic_source || "",
        "UTM Source": supabaseRow.utm_source || "",
        "UTM Medium": supabaseRow.utm_medium || "",
        "UTM Campaign": supabaseRow.utm_campaign || "",
        Organization: supabaseRow.organization || "",
        ipLocation: supabaseRow.ip_location || "",
        ipAddress: supabaseRow.ip_address || "",
        Variant: supabaseRow.variant || "Default",
      };

    case "Behavior_Metrics":
    case "User_Behavior":
    case "Engagement_Metrics":
      return {
        ...base,
        "Session ID": supabaseRow.session_id || "",
        "Visitor ID": supabaseRow.visitor_id || "",
        "Page URL": supabaseRow.page_url || "",
        "Page Path": supabaseRow.page_path || "",
        Category: supabaseRow.category || "",
        Action: supabaseRow.action || "",
        "Metric Name": supabaseRow.metric_name || "",
        Value: supabaseRow.metric_value || "",
        "Element Info": supabaseRow.element_info || "",
        "IP Location": supabaseRow.ip_location || "",
        "IP Address": supabaseRow.ip_address || "",
        Variant: supabaseRow.variant || "Default",
      };

    case "Daily_Reports":
      return {
        ...base,
        Date: supabaseRow.report_date || ts.slice(0, 10),
        "Strategy Sessions": supabaseRow.strategy_sessions || 0,
        "Inbound Leads": supabaseRow.inbound_leads || 0,
        "Course Enquiries": supabaseRow.course_enquiries || 0,
        "Audit Consultations": supabaseRow.audit_consultations || 0,
        "Partner Apps": supabaseRow.partner_apps || 0,
        "Career Apps": supabaseRow.career_apps || 0,
        Estimators: supabaseRow.estimators || 0,
        Registrations: supabaseRow.registrations || 0,
        "Total Actions": supabaseRow.total_actions || 0,
      };

    case "Weekly_Reports":
      return {
        ...base,
        "Week Period": supabaseRow.week_period || "",
        "Strategy Sessions": supabaseRow.strategy_sessions || 0,
        "Inbound Leads": supabaseRow.inbound_leads || 0,
        "Course Enquiries": supabaseRow.course_enquiries || 0,
        "Audit Consultations": supabaseRow.audit_consultations || 0,
        "Partner Apps": supabaseRow.partner_apps || 0,
        "Career Apps": supabaseRow.career_apps || 0,
        Estimators: supabaseRow.estimators || 0,
        Registrations: supabaseRow.registrations || 0,
        "Total Form Submissions": supabaseRow.total_form_submissions || 0,
      };

    case "Monthly_Reports":
      return {
        ...base,
        Month: supabaseRow.month_label || "",
        "Strategy Sessions": supabaseRow.strategy_sessions || 0,
        "Inbound Leads": supabaseRow.inbound_leads || 0,
        "Course Enquiries": supabaseRow.course_enquiries || 0,
        "Audit Consultations": supabaseRow.audit_consultations || 0,
        "Partner Apps": supabaseRow.partner_apps || 0,
        "Career Apps": supabaseRow.career_apps || 0,
        Estimators: supabaseRow.estimators || 0,
        Registrations: supabaseRow.registrations || 0,
        "Total Form Submissions": supabaseRow.total_form_submissions || 0,
      };

    default:
      return { ...base, ...rawBody };
  }
}

export async function postToGoogleSheets(payload, timeoutMs = 12000) {
  const url = getGoogleSheetsUrl();
  if (!url) {
    return { ok: false, error: "GOOGLE_SHEETS_URL not configured" };
  }

  // Test hook support via env flag or explicit test header
  if (process.env.SIMULATE_SHEETS_FAILURE === "true") {
    return { ok: false, error: "Simulated Google Sheets outage (SIMULATE_SHEETS_FAILURE=true)" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { ok: false, status: res.status, error: `Google Apps Script HTTP ${res.status}` };
    }
    const text = await res.text().catch(() => "");
    return { ok: true, status: res.status, responsePreview: text.slice(0, 200) };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, error: sanitizeErrorMessage(err) };
  }
}

function computeNextRetryAt(attempts) {
  const delaySeconds = Math.min(
    MAX_BACKOFF_SECONDS,
    BASE_BACKOFF_SECONDS * Math.pow(2, Math.max(0, attempts - 1))
  );
  return new Date(Date.now() + delaySeconds * 1000).toISOString();
}

async function recordFallbackStat(field, delta = 1) {
  try {
    await redis.hincrby(FALLBACK_STATS_KEY, field, delta);
    if (field === "sheets_synced") {
      await redis.hset(FALLBACK_STATS_KEY, { last_synced_at: new Date().toISOString() });
    }
  } catch {
    // non-fatal
  }
}

async function createOutboxJob(supabase, { recordId, supabaseTable, worksheetName, operation, payload }) {
  try {
    const { data, error } = await supabase
      .from("sync_jobs")
      .upsert(
        {
          record_id: recordId,
          supabase_table: supabaseTable,
          worksheet_name: worksheetName,
          operation,
          payload,
          status: "pending",
          attempts: 0,
          max_attempts: MAX_RETRY_ATTEMPTS,
          next_retry_at: new Date().toISOString(),
        },
        { onConflict: "supabase_table,record_id,worksheet_name" }
      )
      .select("id")
      .single();

    if (error) {
      return { jobId: null, outboxAvailable: false, error: error.message };
    }
    return { jobId: data?.id || null, outboxAvailable: true };
  } catch (err) {
    return { jobId: null, outboxAvailable: false, error: err.message };
  }
}

async function updateOutboxJob(supabase, jobId, patch) {
  if (!jobId) return;
  try {
    await supabase
      .from("sync_jobs")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", jobId);
  } catch {
    // non-fatal
  }
}

/**
 * Primary Dual-Write Entrypoint
 * 1. Generates deterministic or new UUID
 * 2. Writes to Supabase PostgreSQL (authoritative)
 * 3. Creates outbox sync_job
 * 4. Synchronizes to Google Sheets (or queues for batched analytics)
 */
export async function writeDualRecord({
  target,
  supabaseRow,
  rawBody = {},
  operation = "insert",
  recordId: providedId = null,
  batchToSheets = false,
  simulateSheetsFailure = false,
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { success: false, statusCode: 503, error: "Supabase database is not configured" };
  }

  const { supabaseTable, worksheetName } = resolveTarget(target);
  const recordId = providedId || supabaseRow.id || null;
  const now = new Date().toISOString();

  const tablesWithUpdatedAt = new Set([
    "leads", "consultation_requests", "strategy_sessions", "course_enquiries",
    "career_applications", "partner_applications", "chatbot_leads", "registrations",
    "user_sessions", "app_tokens",
  ]);

  const rowToInsert = {
    ...supabaseRow,
    ...(recordId ? { id: recordId } : {}),
    ...(tablesWithUpdatedAt.has(supabaseTable) ? { updated_at: supabaseRow.updated_at || now } : {}),
    source_system: "supabase",
    source_worksheet: worksheetName,
    source_record_id: supabaseRow.source_record_id || recordId || crypto.randomUUID(),
    source_timestamp: supabaseRow.source_timestamp || now,
    raw_payload: supabaseRow.raw_payload || rawBody,
  };

  // Step 1: Authoritative write to Supabase PostgreSQL
  const { data: sbData, error: sbError } = await supabase
    .from(supabaseTable)
    .upsert(rowToInsert, { onConflict: "source_system,source_worksheet,source_record_id" })
    .select("id, created_at")
    .single();

  if (sbError) {
    console.error(`[dualStorageService] Supabase write failed (${supabaseTable}):`, sbError.message);
    return { success: false, statusCode: 500, table: supabaseTable, error: sbError.message };
  }

  const confirmedId = sbData?.id || recordId;
  await recordFallbackStat("supabase_written", 1);

  const sheetPayload = buildSheetPayload(worksheetName, confirmedId, rowToInsert, rawBody);

  // Step 2: Create outbox job
  const { jobId } = await createOutboxJob(supabase, {
    recordId: confirmedId,
    supabaseTable,
    worksheetName,
    operation,
    payload: sheetPayload,
  });

  // Step 3: Batched path for high-volume analytics
  if (batchToSheets) {
    await enqueueAnalyticsSync(supabase, {
      jobId,
      recordId: confirmedId,
      supabaseTable,
      worksheetName,
      payload: sheetPayload,
    });
    return {
      success: true,
      id: confirmedId,
      table: supabaseTable,
      worksheet: worksheetName,
      createdAt: sbData?.created_at || now,
      syncStatus: "queued_batch",
    };
  }

  // Step 4: Immediate Google Sheets sync (with safe failure retention)
  const sheetsResult = simulateSheetsFailure
    ? { ok: false, error: "Simulated Google Sheets failure" }
    : await postToGoogleSheets(sheetPayload);

  if (sheetsResult.ok) {
    await updateOutboxJob(supabase, jobId, {
      status: "synced",
      attempts: 1,
      synced_at: new Date().toISOString(),
      last_error: null,
    });
    await recordFallbackStat("sheets_synced", 1);
    return {
      success: true,
      id: confirmedId,
      table: supabaseTable,
      worksheet: worksheetName,
      createdAt: sbData?.created_at || now,
      syncStatus: "synced",
    };
  }

  // Sheets failed — retain Supabase record & mark job pending for exponential backoff retry
  const errMsg = sanitizeErrorMessage(sheetsResult.error);
  await updateOutboxJob(supabase, jobId, {
    status: "pending",
    attempts: 1,
    next_retry_at: computeNextRetryAt(1),
    last_error: errMsg,
  });
  await recordFallbackStat("sheets_pending", 1);

  return {
    success: true,
    id: confirmedId,
    table: supabaseTable,
    worksheet: worksheetName,
    createdAt: sbData?.created_at || now,
    syncStatus: "pending_retry",
    syncWarning: errMsg,
  };
}

async function enqueueAnalyticsSync(supabase, item) {
  let queueLen = 0;
  try {
    queueLen = await redis.rpush(ANALYTICS_QUEUE_KEY, JSON.stringify(item));
  } catch {
    memoryAnalyticsQueue.push(item);
    queueLen = memoryAnalyticsQueue.length;
  }

  if (queueLen >= ANALYTICS_BATCH_THRESHOLD) {
    await flushAnalyticsBatch(supabase, ANALYTICS_BATCH_THRESHOLD);
  }
}

export async function flushAnalyticsBatch(supabaseClient = null, maxItems = 20) {
  const supabase = supabaseClient || getSupabaseAdmin();
  const items = [];

  for (let i = 0; i < maxItems; i++) {
    let raw = null;
    try {
      raw = await redis.lpop(ANALYTICS_QUEUE_KEY);
    } catch {
      raw = memoryAnalyticsQueue.shift() || null;
    }
    if (!raw) break;
    try {
      items.push(typeof raw === "string" ? JSON.parse(raw) : raw);
    } catch {
      // ignore malformed
    }
  }

  let synced = 0;
  let failed = 0;

  for (const item of items) {
    const res = await postToGoogleSheets(item.payload);
    if (res.ok) {
      synced++;
      await updateOutboxJob(supabase, item.jobId, {
        status: "synced",
        attempts: 1,
        synced_at: new Date().toISOString(),
        last_error: null,
      });
      await recordFallbackStat("sheets_synced", 1);
    } else {
      failed++;
      await updateOutboxJob(supabase, item.jobId, {
        status: "pending",
        attempts: 1,
        next_retry_at: computeNextRetryAt(1),
        last_error: sanitizeErrorMessage(res.error),
      });
    }
  }

  return { processed: items.length, synced, failed };
}

export async function retryPendingSyncJobs({ limit = 20, force = false } = {}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, error: "Supabase not configured" };
  }

  const nowIso = new Date().toISOString();
  let query = supabase
    .from("sync_jobs")
    .select("*")
    .in("status", ["pending", "failed"])
    .lt("attempts", MAX_RETRY_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (!force) {
    query = query.lte("next_retry_at", nowIso);
  }

  const { data: jobs, error } = await query;
  if (error) {
    return { ok: false, error: error.message, retried: 0, synced: 0, failed: 0 };
  }

  let synced = 0;
  let failed = 0;

  for (const job of jobs || []) {
    const nextAttempts = (job.attempts || 0) + 1;
    const res = await postToGoogleSheets(job.payload);
    if (res.ok) {
      synced++;
      await updateOutboxJob(supabase, job.id, {
        status: "synced",
        attempts: nextAttempts,
        synced_at: new Date().toISOString(),
        last_error: null,
      });
      await recordFallbackStat("sheets_synced", 1);
    } else {
      failed++;
      const exhausted = nextAttempts >= (job.max_attempts || MAX_RETRY_ATTEMPTS);
      await updateOutboxJob(supabase, job.id, {
        status: exhausted ? "dead_letter" : "pending",
        attempts: nextAttempts,
        next_retry_at: computeNextRetryAt(nextAttempts),
        last_error: sanitizeErrorMessage(res.error),
      });
    }
  }

  return { ok: true, retried: (jobs || []).length, synced, failed };
}

export async function getSyncStatusSummary() {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, error: "Supabase not configured" };
  }

  let analyticsQueueDepth = memoryAnalyticsQueue.length;
  try {
    analyticsQueueDepth = (await redis.llen(ANALYTICS_QUEUE_KEY)) || 0;
  } catch {
    // ignore
  }

  const { data: jobs, error } = await supabase
    .from("sync_jobs")
    .select("status, worksheet_name, last_error, synced_at, created_at, attempts")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    // Graceful fallback if 003_sync_jobs_outbox.sql hasn't been applied yet
    let fallback = {};
    try {
      fallback = (await redis.hgetall(FALLBACK_STATS_KEY)) || {};
    } catch {
      fallback = {};
    }
    return {
      ok: true,
      outboxTableReady: false,
      outboxNotice: "Run supabase/migrations/003_sync_jobs_outbox.sql in Supabase SQL Editor to enable persistent outbox tracking.",
      totalReceived: Number(fallback.supabase_written || 0),
      supabaseWritten: Number(fallback.supabase_written || 0),
      sheetsSynced: Number(fallback.sheets_synced || 0),
      pendingSync: Number(fallback.sheets_pending || 0) + analyticsQueueDepth,
      failedSync: 0,
      lastSuccessfulSyncAt: fallback.last_synced_at || null,
      analyticsQueueDepth,
      failedWorksheets: [],
    };
  }

  let sheetsSynced = 0;
  let pendingSync = 0;
  let failedSync = 0;
  let lastSuccessfulSyncAt = null;
  const failedMap = {};

  for (const job of jobs || []) {
    if (job.status === "synced") {
      sheetsSynced++;
      if (job.synced_at && (!lastSuccessfulSyncAt || job.synced_at > lastSuccessfulSyncAt)) {
        lastSuccessfulSyncAt = job.synced_at;
      }
    } else if (job.status === "pending") {
      pendingSync++;
      if (job.last_error) {
        if (!failedMap[job.worksheet_name]) {
          failedMap[job.worksheet_name] = { worksheet: job.worksheet_name, pendingOrFailedCount: 0, lastError: job.last_error };
        }
        failedMap[job.worksheet_name].pendingOrFailedCount++;
      }
    } else if (job.status === "failed" || job.status === "dead_letter") {
      failedSync++;
      if (!failedMap[job.worksheet_name]) {
        failedMap[job.worksheet_name] = { worksheet: job.worksheet_name, pendingOrFailedCount: 0, lastError: job.last_error };
      }
      failedMap[job.worksheet_name].pendingOrFailedCount++;
    }
  }

  return {
    ok: true,
    outboxTableReady: true,
    totalReceived: (jobs || []).length,
    supabaseWritten: (jobs || []).length,
    sheetsSynced,
    pendingSync,
    failedSync,
    lastSuccessfulSyncAt,
    analyticsQueueDepth,
    failedWorksheets: Object.values(failedMap),
  };
}

