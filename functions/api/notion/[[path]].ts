// Cloudflare Pages Function — hardened same-origin relay for the Notion API.
// Strictly allowlists Notion endpoint prefixes, HTTP methods, and request size.

const MAX_BODY_BYTES = 16 * 1024;
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PATCH"]);
const ALLOWED_PREFIX = /^(databases|pages|blocks|users|search)(\/|$)/;

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const onRequest: PagesFunction = async (ctx) => {
  const method = ctx.request.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    return jsonError("method_not_allowed", 405);
  }

  const fetchSite = ctx.request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonError("forbidden_origin", 403);
  }

  const url = new URL(ctx.request.url);
  const path = url.pathname.replace(/^\/api\/notion\//, "");

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(decodeURIComponent(path));
  } catch {
    return jsonError("invalid_or_forbidden_path", 400);
  }

  if (
    !path ||
    path.includes("..") ||
    path.toLowerCase().includes("%2e") ||
    decodedPath.includes("..") ||
    decodedPath.includes("\\") ||
    !ALLOWED_PREFIX.test(decodedPath)
  ) {
    return jsonError("invalid_or_forbidden_path", 400);
  }

  const auth = ctx.request.headers.get("Authorization") ?? "";
  if (!auth.trim()) {
    return jsonError("missing_authorization", 401);
  }

  const init: RequestInit = {
    method,
    headers: {
      Authorization: auth,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    },
  };

  if (method !== "GET" && method !== "HEAD") {
    const declared = Number(ctx.request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return jsonError("payload_too_large", 413);
    }
    const bodyText = await ctx.request.text();
    if (new TextEncoder().encode(bodyText).byteLength > MAX_BODY_BYTES) {
      return jsonError("payload_too_large", 413);
    }
    init.body = bodyText;
  }

  const upstream = `https://api.notion.com/v1/${path}${url.search}`;
  let res: Response;
  try {
    res = await fetch(upstream, init);
  } catch {
    return jsonError("upstream_unreachable", 502);
  }
  const data = await res.text();
  return new Response(data, {
    status: res.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
};
