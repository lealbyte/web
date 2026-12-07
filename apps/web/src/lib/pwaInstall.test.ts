import { describe, expect, it } from "vitest";
import {
  detectInstallPlatform,
  getInstallInstructionsPtBr,
  isStandaloneDisplayMode,
} from "./pwaInstall";

describe("pwaInstall helpers", () => {
  it("detecta iOS (iPhone, iPad e iPadOS em modo desktop)", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"
      )
    ).toBe("ios");

    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5
      )
    ).toBe("ios");
  });

  it("detecta Android e Desktop corretamente", () => {
    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile"
      )
    ).toBe("android");

    expect(
      detectInstallPlatform(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0"
      )
    ).toBe("desktop");
  });

  it("identifica modo instalado (standalone) no Android/Desktop e no Safari iOS", () => {
    expect(isStandaloneDisplayMode(false, false)).toBe(false);
    expect(isStandaloneDisplayMode(true, false)).toBe(true);
    expect(isStandaloneDisplayMode(false, true)).toBe(true);
  });

  it("retorna instruções claras em pt-BR para cada plataforma", () => {
    const ios = getInstallInstructionsPtBr("ios");
    expect(ios.platformLabel).toContain("iPhone");
    expect(ios.steps).toHaveLength(3);
    expect(ios.steps.join(" ")).toContain("Tela de Início");

    const android = getInstallInstructionsPtBr("android");
    expect(android.platformLabel).toContain("Android");
    expect(android.steps.join(" ")).toContain("Instalar");

    const desktop = getInstallInstructionsPtBr("desktop");
    expect(desktop.steps).toHaveLength(3);
  });
});
