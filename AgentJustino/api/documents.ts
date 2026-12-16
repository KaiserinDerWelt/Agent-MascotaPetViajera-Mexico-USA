// Vercel function: POST /api/documents. The only app write path into public.documents.
// All checks (admin token, payload validation, service role insert) live in lib/documentsApi.ts.
import { handleDocumentsRequest } from "../lib/documentsApi.ts";

export function POST(request: Request): Promise<Response> {
  return handleDocumentsRequest(request, process.env);
}
