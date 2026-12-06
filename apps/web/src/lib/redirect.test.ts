import { describe, expect, it } from "vitest";
import { getSafeInternalRedirect } from "./redirect";

describe("getSafeInternalRedirect", () => {
  it("aceita caminhos internos válidos", () => {
    expect(getSafeInternalRedirect("/app")).toBe("/app");
    expect(getSafeInternalRedirect("/convite/abc123")).toBe("/convite/abc123");
    expect(getSafeInternalRedirect("/app?familia=123")).toBe("/app?familia=123");
  });

  it("bloqueia URLs externas e protocol-relative (Open Redirect)", () => {
    expect(getSafeInternalRedirect("https://evil.example.com")).toBe("/app");
    expect(getSafeInternalRedirect("//evil.example.com")).toBe("/app");
    expect(getSafeInternalRedirect("/\\evil.example.com")).toBe("/app");
    expect(getSafeInternalRedirect("")).toBe("/app");
    expect(getSafeInternalRedirect(undefined)).toBe("/app");
  });
});
