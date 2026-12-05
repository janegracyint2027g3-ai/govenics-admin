// api/_lib/supabase.js
// Server-side Supabase PostgreSQL client (uses Secret_key / SUPABASE_SECRET_KEY)
// NEVER import this file in frontend code.

import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

function ensureEnvLoaded() {
  if ((process.env.SUPABASE_URL || process.env.Project_URL) &&
      (process.env.SUPABASE_SECRET_KEY || process.env.Secret_key)) {
    return;
  }
  for (const filename of [".env.local", ".env"]) {
    try {
      const fullPath = path.resolve(process.cwd(), filename);
      if (!fs.existsSync(fullPath)) continue;
      const content = fs.readFileSync(fullPath, "utf-8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const match = trimmed.match(/^([\w.-]+)\s*=\s*(.*)$/);
        if (!match) continue;
        const key = match[1];
        let val = match[2].trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = val;
      }
    } catch { /* best-effort */ }
  }
}

ensureEnvLoaded();

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.Project_URL || "").trim().replace(/\/$/, "");
  const secretKey = (process.env.SUPABASE_SECRET_KEY || process.env.Secret_key || "").trim();
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.Publishable_key || "").trim();
  return { url, secretKey, publishableKey };
}

let _adminClient = null;

export function getSupabaseAdmin() {
  if (_adminClient) return _adminClient;
  const { url, secretKey } = getSupabaseConfig();
  if (!url || !secretKey) {
    return null;
  }
  _adminClient = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return _adminClient;
}

export async function checkSupabaseHealth() {
  const { url, secretKey } = getSupabaseConfig();
  if (!url || !secretKey) {
    return { ok: false, configured: false, error: "Supabase URL or Secret Key not configured" };
  }
  try {
    const res = await fetch(`${url}/rest/v1/`, {
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
      },
    });
    return {
      ok: res.ok,
      configured: true,
      status: res.status,
      url,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      error: err.message,
      url,
    };
  }
}

export async function insertRow(table, row) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { data: null, error: new Error("Supabase not configured") };
  }
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) {
    console.error(`[Supabase insertRow:${table}]`, error.message);
  }
  return { data, error };
}

export async function upsertRow(table, row, onConflict = "source_system,source_worksheet,source_record_id") {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { data: null, error: new Error("Supabase not configured") };
  }
  const { data, error } = await supabase
    .from(table)
    .upsert(row, { onConflict })
    .select()
    .single();
  if (error) {
    console.error(`[Supabase upsertRow:${table}]`, error.message);
  }
  return { data, error };
}

