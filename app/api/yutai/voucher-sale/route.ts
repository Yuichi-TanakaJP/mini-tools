import { NextResponse } from "next/server";
import { isSyncConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store" };
const VALID_OUTCOMES = new Set([
  "invalid_input", "invalid_confirmation", "confirmation_expired", "conflict",
  "not_found", "insufficient_balance", "forbidden", "unavailable",
]);

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function configuredSaleApi(raw: string | undefined): URL | null {
  try {
    if (!raw) return null;
    const url = new URL(raw);
    if (
      url.protocol !== "https:" || url.username || url.password || url.search || url.hash
      || !["", "/"].includes(url.pathname)
    ) return null;
    return new URL("/yutai/rewards/sales", url);
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const source = request.headers.get("Origin");
  if (source !== new URL(request.url).origin) return json({ status: "forbidden" }, 403);
  const owner = process.env.STOCK_NOTES_OWNER_USER_ID;
  const credential = process.env.STOCK_NOTES_YUTAI_REST_WRITE_TOKEN;
  const api = configuredSaleApi(process.env.STOCK_NOTES_API_BASE_URL);
  if (!isSyncConfigured() || !owner || !credential || !api) return json({ status: "unavailable" }, 503);
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return json({ status: "unauthorized" }, 401);
    if (user.id !== owner) return json({ status: "forbidden" }, 403);
  } catch {
    return json({ status: "unavailable" }, 503);
  }

  let body: unknown;
  try {
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return json({ status: "invalid_input" }, 422);
    }
    const text = await request.text();
    if (text.length > 12_000) return json({ status: "invalid_input" }, 422);
    body = JSON.parse(text);
  } catch {
    return json({ status: "invalid_input" }, 422);
  }
  if (!body || typeof body !== "object" || !("request" in body)) return json({ status: "invalid_input" }, 422);

  try {
    const upstream = await fetch(api, {
      method: "POST",
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const result = await upstream.json();
    if (!upstream.ok) {
      if (VALID_OUTCOMES.has(result?.status)) return json({ status: result.status }, upstream.status);
      if (upstream.status === 422) return json({ status: "invalid_input" }, 422);
      return json({ status: "upstream_unavailable" }, 502);
    }
    if (result?.outcome === "confirmation_required" && typeof result.confirmation === "string"
      && Number.isSafeInteger(result.before?.remaining_quantity)
      && Number.isSafeInteger(result.after?.remaining_quantity)) {
      return json({
        outcome: result.outcome, confirmation: result.confirmation,
        before: { remaining_quantity: result.before?.remaining_quantity },
        after: { remaining_quantity: result.after?.remaining_quantity },
      });
    }
    if (result?.outcome === "saved" && typeof result.operation_id === "string") {
      return json({ outcome: result.outcome, operation_id: result.operation_id, replayed: result.replayed === true });
    }
  } catch {
    // The upstream may have committed before the response was interrupted.
  }
  return json({ status: "upstream_unavailable" }, 502);
}
