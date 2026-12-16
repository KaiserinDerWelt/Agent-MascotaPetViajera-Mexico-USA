// Vercel function: GET /api/health reports whether the deployment is configured (never the values).
import { handleHealth } from "../lib/health.ts";

export function GET(request: Request): Promise<Response> {
  return handleHealth(request, process.env);
}
