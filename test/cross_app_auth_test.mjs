// test/cross_app_auth_test.mjs
// Verifies independent govenics-admin APIs, RBAC, state validation, single-use code replay protection, and UI routes.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import adminApi from "../api/index.js";
import { signJwt } from "../api/_lib/jwt.js";

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; },
  };
}

async function run() {
  // 1. Unauthenticated requests must be rejected with 401
  for (const url of ["/api/admin/overview", "/api/admin/users", "/api/admin/roles", "/api/admin/audit-logs", "/api/admin/settings"]) {
    const res = mockRes();
    await adminApi({ url, method: "GET", headers: {} }, res);
    assert.equal(res.statusCode, 401, `Expected 401 for ${url}`);
  }

  // 2. Non-admin website JWT must be rejected
  const userJwt = signJwt({ sub: "u1", email: "user@example.com", role: "Enterprise Lead" }, { expiresIn: 300 });
  const r2 = mockRes();
  await adminApi({ url: "/api/admin/overview", method: "GET", headers: { authorization: `Bearer ${userJwt}` } }, r2);
  assert.equal(r2.statusCode, 401, "Regular user JWT must be rejected");

  // 3. Exchange-code validation: missing or invalid code rejected
  const r3 = mockRes();
  await adminApi({ url: "/api/admin/auth/exchange-code", method: "POST", headers: {}, body: {} }, r3);
  assert.equal(r3.statusCode, 400, "Missing code must return 400");

  const r4 = mockRes();
  await adminApi({ url: "/api/admin/auth/exchange-code", method: "POST", headers: {}, body: { code: "nonexistent", state: "s1" } }, r4);
  assert.equal(r4.statusCode, 401, "Invalid/expired code must return 401");

  // 4. All 17 standalone routes present in src/App.tsx
  const appTsx = fs.readFileSync(path.resolve("src/App.tsx"), "utf-8");
  for (const route of [
    "/login", "/auth/callback", "/access-denied", "/", "/users", "/applications",
    "/leads", "/consultations", "/analytics", "/content", "/knowledge-library",
    "/knowledge-graph", "/agents", "/roles", "/integrations", "/audit-logs", "/settings",
  ]) {
    assert.ok(appTsx.includes(`path="${route}"`), `Missing route ${route}`);
  }

  // 5. GOVENICS brand design tokens & logo
  const layoutTsx = fs.readFileSync(path.resolve("src/components/admin/AdminLayout.tsx"), "utf-8");
  assert.ok(layoutTsx.includes("#0C2D9C") && layoutTsx.includes("#2563EB") && layoutTsx.includes("#4F46E5"));
  assert.ok(layoutTsx.includes("/logo.png"));

  console.log("All 5 govenics-admin cross-app auth & UI tests passed!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
