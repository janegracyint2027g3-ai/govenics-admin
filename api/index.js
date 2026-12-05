// GOVENICS Admin Application — Independent Vercel Serverless API Gateway
import adminHandler from "./_handlers/admin/index.js";

export default async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("X-Govenics-Admin-Gateway", "v1.0");
  return adminHandler(req, res);
}
