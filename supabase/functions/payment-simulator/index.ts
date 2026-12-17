import { createClient } from "npm:@supabase/supabase-js@2";

type Err = { code?: string; message: string };
type Res = { data: unknown; error: Err | null };
export type Client = {
  auth: { getUser(): Promise<{ data: { user: { id: string } | null } }> };
  rpc(name: string, args: Record<string, unknown>): PromiseLike<Res>;
};
export type Deps = {
  env(key: string): string | undefined;
  userClient(authHeader: string): Client;
  serviceClient(): Client;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function mapError(e: Err): Response {
  if (e.message === "illegal_transition") return json(409, { error: "illegal_transition" });
  if (e.code === "22023") return json(422, { error: "invalid_amount_or_reference" });
  if (e.code === "42501") return json(403, { error: "forbidden" });
  if (e.code === "P0002") return json(404, { error: "not_found" });
  console.error("payment-simulator db error", e.code); // no details to the client
  return json(500, { error: "internal_error" });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (deps.env("PAYMENT_SIMULATOR_ENABLED") !== "true") return json(403, { error: "simulator_disabled" });
  const auth = req.headers.get("Authorization");
  if (!auth) return json(401, { error: "unauthorized" });

  const body = await req.json().catch(() => null);
  const { contract_id, action } = body ?? {};
  if (typeof contract_id !== "string" || !UUID.test(contract_id) || (action !== "pay" && action !== "release")) {
    return json(400, { error: "invalid_input" });
  }

  const user = deps.userClient(auth);
  const { data: { user: me } } = await user.auth.getUser();
  if (!me) return json(401, { error: "unauthorized" });

  const { data: c, error } = await user.rpc("get_contract", { p_id: contract_id });
  if (error) return mapError(error);
  if (!c) return json(404, { error: "not_found" });
  const contract = c as { my_role: string; price_cents: number };
  if (contract.my_role !== "buyer") return json(403, { error: "forbidden" });

  const svc = deps.serviceClient();
  const { error: e } = action === "pay"
    ? await svc.rpc("lock_funds", {
      p_id: contract_id,
      p_provider_ref: "sim_" + crypto.randomUUID(),
      p_amount_cents: contract.price_cents,
    })
    : await svc.rpc("complete_contract", { p_id: contract_id });
  return e ? mapError(e) : json(200, { ok: true });
}

if (import.meta.main) {
  const env = (k: string) => Deno.env.get(k);
  Deno.serve((req) =>
    handler(req, {
      env,
      userClient: (h) =>
        createClient(env("SUPABASE_URL")!, env("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: h } } }),
      serviceClient: () => createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!),
    })
  );
}
