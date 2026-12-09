import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as composePOST } from "@/app/api/ai/compose/route";
import { resetRateLimits } from "@/lib/server/rate-limit";
import { getUpstashConfig, hashClient, limitRequest, resetFallbackWarning } from "@/lib/server/shared-rate-limit";

const UPSTASH = "https://example-upstash.test";
const limits = { perMinute: 2, perDay: 40, globalPerDay: 500 };

const composeBody = {
  messageType: "cold_email",
  objective: "Book a call",
  prospect: { name: "Dana Lee", company: "Brightline" },
  sender: { name: "Sam" },
  profile: null,
  samples: [{ title: "", content: "Hey Priya, worth a chat? Sam" }],
};

function composeRequest() {
  return new Request("http://localhost:3000/api/ai/compose", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify(composeBody),
  });
}

/** Routes fetch calls: Upstash gets `upstash()`, everything else gets a valid OpenAI reply. */
function mockFetch(upstash: () => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).startsWith(UPSTASH)) return upstash();
    return Response.json({
      choices: [
        {
          message: { content: JSON.stringify({ subject: "Hi", body: "Hey Dana", personalization: [] }) },
          finish_reason: "stop",
        },
      ],
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const upstashCalls = (fn: ReturnType<typeof mockFetch>) =>
  fn.mock.calls.filter(([url]) => String(url).startsWith(UPSTASH)) as unknown as [string, RequestInit][];

beforeEach(() => {
  resetRateLimits();
  resetFallbackWarning();
  vi.stubEnv("OPENAI_API_KEY", "sk-test");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", `${UPSTASH}/`);
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-token");
  vi.stubEnv("KV_REST_API_URL", "");
  vi.stubEnv("KV_REST_API_TOKEN", "");
  vi.stubEnv("RATE_LIMIT_HASH_SECRET", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("Upstash configuration", () => {
  it("reads Upstash or Vercel Marketplace variable names", () => {
    expect(getUpstashConfig()).toEqual({ url: UPSTASH, token: "upstash-token" });
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(getUpstashConfig()).toBeNull();
    vi.stubEnv("KV_REST_API_URL", "https://kv.test");
    vi.stubEnv("KV_REST_API_TOKEN", "kv-token");
    expect(getUpstashConfig()).toEqual({ url: "https://kv.test", token: "kv-token" });
  });
});

describe("shared rate limiter", () => {
  it("sends one atomic EVAL with hashed client keys", async () => {
    const fn = mockFetch(() => Response.json({ result: [0, 0] }));
    expect(await limitRequest("203.0.113.7", limits)).toEqual({ ok: true });

    const [[url, init]] = upstashCalls(fn);
    expect(url).toBe(UPSTASH);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer upstash-token");
    const command = JSON.parse(init.body as string) as string[];
    expect(command[0]).toBe("EVAL");
    expect(command[2]).toBe("3");
    const keys = command.slice(3, 6);
    expect(keys[0]).toMatch(/^outwrite:rl:m:[0-9a-f]{32}$/);
    expect(keys[1]).toMatch(/^outwrite:rl:d:[0-9a-f]{32}$/);
    expect(keys[2]).toBe("outwrite:rl:global");
    expect(command.slice(6)).toEqual(["2", "40", "500", "60000", "86400000", "86400000"]);
    // The raw IP address is never sent to Redis.
    expect(init.body).not.toContain("203.0.113.7");
  });

  it("keys clients with a salted hash, not a plain SHA-256 of the IP", async () => {
    const ip = "203.0.113.7";
    const plain = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip))).slice(0, 16),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    const a = await hashClient(ip, "secret-a");
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(plain);
    expect(await hashClient(ip, "secret-a")).toBe(a);
    expect(await hashClient(ip, "secret-b")).not.toBe(a);
  });

  it("uses RATE_LIMIT_HASH_SECRET when set, otherwise the Upstash token", async () => {
    const keyFor = async () => {
      const fn = mockFetch(() => Response.json({ result: [0, 0] }));
      await limitRequest("203.0.113.7", limits);
      const [[, init]] = upstashCalls(fn);
      return (JSON.parse(init.body as string) as string[])[3];
    };
    expect(await keyFor()).toBe(`outwrite:rl:m:${await hashClient("203.0.113.7", "upstash-token")}`);
    vi.stubEnv("RATE_LIMIT_HASH_SECRET", "dedicated-secret");
    expect(await keyFor()).toBe(`outwrite:rl:m:${await hashClient("203.0.113.7", "dedicated-secret")}`);
  });

  it("maps a full window to a client or global limit with the remaining time", async () => {
    mockFetch(() => Response.json({ result: [1, 12_300] }));
    expect(await limitRequest("a", limits)).toEqual({ ok: false, scope: "client", retryAfterSeconds: 13 });
    mockFetch(() => Response.json({ result: [3, 3_600_000] }));
    expect(await limitRequest("a", limits)).toEqual({ ok: false, scope: "global", retryAfterSeconds: 3600 });
    mockFetch(() => Response.json({ result: [2, -1] }));
    expect(await limitRequest("a", limits)).toMatchObject({ retryAfterSeconds: 86_400 });
  });

  it("returns 429 from the route when the shared limit is reached", async () => {
    const fn = mockFetch(() => Response.json({ result: [1, 30_000] }));
    const res = await composePOST(composeRequest());
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
    // The provider is never called once limited.
    expect(fn.mock.calls.every(([url]) => String(url).startsWith(UPSTASH))).toBe(true);
  });

  it("falls back to per-instance limits when Upstash fails, rather than failing open", async () => {
    vi.stubEnv("AI_RATE_LIMIT_PER_MINUTE", "2");
    mockFetch(() => new Response("unavailable", { status: 503 }));
    expect((await composePOST(composeRequest())).status).toBe(200);
    expect((await composePOST(composeRequest())).status).toBe(200);
    expect((await composePOST(composeRequest())).status).toBe(429);
    // Logged once, without request data.
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("treats an Upstash error body as unavailable", async () => {
    mockFetch(() => Response.json({ error: "ERR script error" }));
    expect(await limitRequest("a", limits)).toEqual({ ok: true });
    expect(console.error).toHaveBeenCalledTimes(1);
  });
});
