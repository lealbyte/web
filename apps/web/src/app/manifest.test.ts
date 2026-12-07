import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("PWA manifest", () => {
  it("expõe metadados instaláveis pt-BR e ícones 192/512", () => {
    const data = manifest();
    expect(data.short_name).toBe("BabyCare");
    expect(data.display).toBe("standalone");
    expect(data.start_url).toBe("/app");
    expect(data.lang).toBe("pt-BR");
    expect(data.theme_color).toBe("#7C3AED");
    expect(data.background_color).toBe("#FFFDFC");
    expect(data.icons?.map((i) => i.src)).toEqual([
      "/icon-192.png",
      "/icon-512.png",
      "/icon-maskable-512.png",
    ]);
  });
});
