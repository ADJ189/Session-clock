// Minimal Cloudflare Pages Function ambient types so functions/ typechecks
// without pulling an extra @cloudflare/workers-types dependency.
interface EventContext<Env = Record<string, unknown>, Params extends string = string, Data = Record<string, unknown>> {
  request: Request;
  env: Env;
  params: Record<Params, string | string[]>;
  data: Data;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
}

type PagesFunction<Env = Record<string, unknown>, Params extends string = string, Data = Record<string, unknown>> = (
  context: EventContext<Env, Params, Data>,
) => Response | Promise<Response>;
