import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("retorna status ok e nunca expõe segredos", async () => {
    const response = GET();
    expect(response.status).toBe(200);

    const payload = (await response.json()) as Record<string, unknown>;
    expect(payload.status).toBe("ok");
    expect(payload.phase).toBe("phase-4a-photos-realtime");
    expect(typeof payload.supabaseConfigured).toBe("boolean");
    expect(typeof payload.timestampUtc).toBe("string");
    expect(JSON.stringify(payload)).not.toContain("SERVICE_ROLE");
  });
});
