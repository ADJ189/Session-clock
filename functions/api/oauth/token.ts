// Cloudflare Pages Function — hardened OAuth authorization-code token exchange
// relay for confidential-client providers (Notion, GitHub, Todoist, Linear, Google).
// Stateless: exchanges code/refresh_token using Worker secrets; stores/logs nothing.

interface Env {
  NOTION_CLIENT_ID?: string;
  NOTION_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  TODOIST_CLIENT_ID?: string;
  TODOIST_CLIENT_SECRET?: string;
  LINEAR_CLIENT_ID?: string;
  LINEAR_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ALLOWED_ORIGINS?: string;
}

const MAX_BODY_BYTES = 16 * 1024;
const ALLOWED_GRANTS = new Set(["authorization_code", "refresh_token"]);
const DEFAULT_ALLOWED_ORIGINS = [
  "https://accurate-time.pages.dev",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

const PROVIDERS: Record<
  string,
  { tokenUrl: string; basicAuth?: boolean; jsonBody?: boolean }
> = {
  notion: {
    tokenUrl: "https://api.notion.com/v1/oauth/token",
    basicAuth: true,
    jsonBody: true,
  },
  github: { tokenUrl: "https://github.com/login/oauth/access_token" },
  todoist: { tokenUrl: "https://todoist.com/oauth/access_token" },
  linear: { tokenUrl: "https://api.linear.app/oauth/token" },
  google: { tokenUrl: "https://oauth2.googleapis.com/token" },
};

interface TokenRequestBody {
  provider?: string;
  code?: string;
  redirect_uri?: string;
  code_verifier?: string;
  grant_type?: string;
  refresh_token?: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

function allowedOriginsFor(env: Env, requestUrl: string): Set<string> {
  const origins = new Set(DEFAULT_ALLOWED_ORIGINS);
  try {
    origins.add(new URL(requestUrl).origin);
  } catch {
    /* ignore */
  }
  if (env.ALLOWED_ORIGINS) {
    for (const part of env.ALLOWED_ORIGINS.split(",")) {
      const trimmed = stripTrailingSlashes(part.trim());
      if (trimmed) origins.add(trimmed);
    }
  }
  return origins;
}

function isSameOriginAllowed(request: Request, origins: Set<string>): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const origin = request.headers.get("origin");
  if (origin) {
    return origins.has(stripTrailingSlashes(origin));
  }
  return true;
}

function isRedirectUriAllowed(redirectUri: string, origins: Set<string>): boolean {
  try {
    const parsed = new URL(redirectUri);
    if (!origins.has(parsed.origin)) return false;
    return parsed.pathname === "/" || parsed.pathname === "/index.html" || parsed.pathname === "";
  } catch {
    return false;
  }
}

async function readBoundedText(request: Request, limitBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limitBytes) return null;
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > limitBytes) return null;
  return text;
}

function resolveCredentials(
  env: Env,
  provider: string,
): { clientId: string; clientSecret: string } | null {
  const idKey = `${provider.toUpperCase()}_CLIENT_ID` as keyof Env;
  const secretKey = `${provider.toUpperCase()}_CLIENT_SECRET` as keyof Env;
  const clientId = env[idKey];
  const clientSecret = env[secretKey];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origins = allowedOriginsFor(ctx.env, ctx.request.url);
  if (!isSameOriginAllowed(ctx.request, origins)) {
    return json({ error: "forbidden_origin" }, 403);
  }

  const ct = (ctx.request.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("application/json")) {
    return json({ error: "unsupported_media_type" }, 415);
  }

  const rawBody = await readBoundedText(ctx.request, MAX_BODY_BYTES);
  if (rawBody === null) return json({ error: "payload_too_large" }, 413);

  let body: TokenRequestBody | null = null;
  try {
    const parsed = JSON.parse(rawBody);
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as TokenRequestBody)
      : null;
  } catch {
    body = null;
  }
  if (!body) return json({ error: "invalid_request" }, 400);

  const provider = typeof body.provider === "string" ? body.provider : "";
  const cfg = PROVIDERS[provider];
  if (!cfg) return json({ error: "unknown_provider" }, 400);

  const grantType =
    typeof body.grant_type === "string" ? body.grant_type : "authorization_code";
  if (!ALLOWED_GRANTS.has(grantType)) {
    return json({ error: "unsupported_grant_type" }, 400);
  }

  if (
    (body.code !== undefined && (typeof body.code !== "string" || body.code.length > 2048)) ||
    (body.refresh_token !== undefined &&
      (typeof body.refresh_token !== "string" || body.refresh_token.length > 2048)) ||
    (body.code_verifier !== undefined &&
      (typeof body.code_verifier !== "string" || body.code_verifier.length > 512)) ||
    (body.redirect_uri !== undefined && typeof body.redirect_uri !== "string")
  ) {
    return json({ error: "invalid_parameter_length" }, 400);
  }

  if (body.redirect_uri && !isRedirectUriAllowed(body.redirect_uri, origins)) {
    return json({ error: "invalid_redirect_uri" }, 400);
  }

  const creds = resolveCredentials(ctx.env, provider);
  if (!creds) {
    return json(
      {
        error: "not_configured",
        message: `${provider} OAuth is not configured on this deployment.`,
      },
      501,
    );
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  let requestBody: string | URLSearchParams;

  if (cfg.jsonBody) {
    headers["Content-Type"] = "application/json";
    if (cfg.basicAuth) {
      headers["Authorization"] = `Basic ${btoa(`${creds.clientId}:${creds.clientSecret}`)}`;
    }
    const payload: Record<string, string> = { grant_type: grantType };
    if (body.code) payload.code = body.code;
    if (body.redirect_uri) payload.redirect_uri = body.redirect_uri;
    if (body.refresh_token) payload.refresh_token = body.refresh_token;
    requestBody = JSON.stringify(payload);
  } else {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    const params = new URLSearchParams({ grant_type: grantType });
    if (body.code) params.set("code", body.code);
    if (body.redirect_uri) params.set("redirect_uri", body.redirect_uri);
    if (body.code_verifier) params.set("code_verifier", body.code_verifier);
    if (body.refresh_token) params.set("refresh_token", body.refresh_token);
    if (cfg.basicAuth) {
      headers["Authorization"] = `Basic ${btoa(`${creds.clientId}:${creds.clientSecret}`)}`;
    } else {
      params.set("client_id", creds.clientId);
      params.set("client_secret", creds.clientSecret);
    }
    requestBody = params;
  }

  let upstream: Response;
  try {
    upstream = await fetch(cfg.tokenUrl, { method: "POST", headers, body: requestBody });
  } catch {
    return json({ error: "upstream_unreachable" }, 502);
  }

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
};
