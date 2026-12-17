import { assertEquals } from "jsr:@std/assert@1";
import { handler, type Deps } from "./index.ts";

const ID = "3f2b8a52-6c1e-4d0a-9d6e-0a1b2c3d4e5f";
type Call = [string, Record<string, unknown>];

function setup(o: { enabled?: boolean; user?: boolean; role?: string; svcError?: { code?: string; message: string } } = {}) {
  const svc: Call[] = [];
  const deps: Deps = {
    env: (k) => (k === "PAYMENT_SIMULATOR_ENABLED" ? (o.enabled === false ? "false" : "true") : undefined),
    userClient: () => ({
      auth: { getUser: () => Promise.resolve({ data: { user: o.user === false ? null : { id: "u1" } } }) },
      rpc: (name, args) =>
        Promise.resolve(name === "get_contract" && args.p_id === ID
          ? { data: o.role === "none" ? null : { my_role: o.role ?? "buyer", price_cents: 12500 }, error: null }
          : { data: null, error: { message: "not_found", code: "P0002" } }),
    }),
    serviceClient: () => ({
      auth: { getUser: () => Promise.reject(new Error("unused")) },
      rpc: (name, args) => {
        svc.push([name, args]);
        return Promise.resolve({ data: null, error: o.svcError ?? null });
      },
    }),
  };
  return { deps, svc };
}
const req = (body: unknown, init: RequestInit = {}) =>
  new Request("http://x/", {
    method: "POST",
    headers: { Authorization: "Bearer t" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
const run = async (r: Request, o?: Parameters<typeof setup>[0]) => {
  const s = setup(o);
  const res = await handler(r, s.deps);
  return { status: res.status, body: await res.json(), svc: s.svc };
};

Deno.test("405 on non-POST", async () => {
  assertEquals((await run(new Request("http://x/", { method: "GET" }))).status, 405);
});
Deno.test("403 simulator_disabled", async () => {
  const r = await run(req({ contract_id: ID, action: "pay" }), { enabled: false });
  assertEquals([r.status, r.body.error], [403, "simulator_disabled"]);
});
Deno.test("401 without JWT", async () => {
  const r = await run(new Request("http://x/", { method: "POST", body: "{}" }));
  assertEquals(r.status, 401);
  assertEquals((await run(req({ contract_id: ID, action: "pay" }), { user: false })).status, 401);
});
Deno.test("400 bad input", async () => {
  for (const b of ["{oops", { contract_id: "nope", action: "pay" }, { contract_id: ID, action: "x" }]) {
    assertEquals((await run(req(b))).status, 400);
  }
});
Deno.test("403 non-buyer / 404 unknown contract", async () => {
  assertEquals((await run(req({ contract_id: ID, action: "pay" }), { role: "seller" })).status, 403);
  assertEquals((await run(req({ contract_id: ID, action: "pay" }), { role: "none" })).status, 404);
});
Deno.test("pay calls lock_funds with price and sim_ ref", async () => {
  const r = await run(req({ contract_id: ID, action: "pay" }));
  assertEquals(r.status, 200);
  const [name, a] = r.svc[0];
  assertEquals(name, "lock_funds");
  assertEquals([a.p_id, a.p_amount_cents], [ID, 12500]);
  assertEquals(String(a.p_provider_ref).startsWith("sim_"), true);
});
Deno.test("release calls complete_contract", async () => {
  const r = await run(req({ contract_id: ID, action: "release" }));
  assertEquals([r.status, r.svc], [200, [["complete_contract", { p_id: ID }]]]);
});
Deno.test("DB error mapping", async () => {
  const cases: [{ code?: string; message: string }, number][] = [
    [{ message: "illegal_transition" }, 409],
    [{ code: "22023", message: "amount_mismatch" }, 422],
    [{ code: "42501", message: "forbidden" }, 403],
    [{ code: "P0002", message: "not_found" }, 404],
    [{ message: "relation secret_table failed" }, 500],
  ];
  for (const [svcError, status] of cases) {
    const r = await run(req({ contract_id: ID, action: "release" }), { svcError });
    assertEquals(r.status, status);
    assertEquals(JSON.stringify(r.body).includes("secret_table"), false);
  }
});
