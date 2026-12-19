import { test } from "node:test";
import assert from "node:assert/strict";

const oauthMod = await import("../functions/api/oauth/token.ts");
const notionMod = await import("../functions/api/notion/[[path]].ts");

function makeCtx(request: Request, env: Record<string, string | undefined> = {}) {
  return {
    request,
    env,
    params: {},
    data: {},
    next: async () => new Response("next"),
    waitUntil: () => {},
    passThroughOnException: () => {},
  };
}

test("oauth token proxy rejects cross-site Sec-Fetch-Site", async () => {
  const req = new Request("https://accurate-time.pages.dev/api/oauth/token", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "cross-site",
    },
    body: JSON.stringify({ provider: "github", code: "abc" }),
  });
  const res = await oauthMod.onRequestPost(makeCtx(req));
  assert.equal(res.status, 403);
});

test("oauth token proxy rejects non-JSON content-type", async () => {
  const req = new Request("https://accurate-time.pages.dev/api/oauth/token", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "{}",
  });
  const res = await oauthMod.onRequestPost(makeCtx(req));
  assert.equal(res.status, 415);
});

test("oauth token proxy rejects unknown provider, bad grant_type, and foreign redirect_uri", async () => {
  const base = (body: object) =>
    new Request("https://accurate-time.pages.dev/api/oauth/token", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://accurate-time.pages.dev",
      },
      body: JSON.stringify(body),
    });

  assert.equal((await oauthMod.onRequestPost(makeCtx(base({ provider: "evil" })))).status, 400);
  assert.equal(
    (await oauthMod.onRequestPost(makeCtx(base({ provider: "github", grant_type: "password" })))).status,
    400,
  );
  assert.equal(
    (
      await oauthMod.onRequestPost(
        makeCtx(base({ provider: "github", code: "abc", redirect_uri: "https://evil.example/" })),
      )
    ).status,
    400,
  );
  assert.equal(
    (await oauthMod.onRequestPost(makeCtx(base({ provider: "github", code: "x".repeat(3000) })))).status,
    400,
  );
  assert.equal(
    (await oauthMod.onRequestPost(makeCtx(base({ provider: "github", code: "abc" })))).status,
    501,
  );
});

test("notion proxy rejects disallowed methods, traversal paths, and missing auth", async () => {
  const delReq = new Request("https://accurate-time.pages.dev/api/notion/pages/123", {
    method: "DELETE",
    headers: { Authorization: "Bearer test" },
  });
  assert.equal((await notionMod.onRequest(makeCtx(delReq))).status, 405);

  const travReq = new Request("https://accurate-time.pages.dev/api/notion/databases/%252e%252e/users", {
    method: "GET",
    headers: { Authorization: "Bearer test" },
  });
  assert.equal((await notionMod.onRequest(makeCtx(travReq))).status, 400);

  const badPrefixReq = new Request("https://accurate-time.pages.dev/api/notion/oauth/token", {
    method: "POST",
    headers: { Authorization: "Bearer test" },
    body: "{}",
  });
  assert.equal((await notionMod.onRequest(makeCtx(badPrefixReq))).status, 400);

  const noAuthReq = new Request("https://accurate-time.pages.dev/api/notion/search", {
    method: "POST",
    body: "{}",
  });
  assert.equal((await notionMod.onRequest(makeCtx(noAuthReq))).status, 401);
});
