import { describe, expect, it } from "vitest";
import {
  CATEGORY_TOKENS,
  COLORS,
  ORDERED_CATEGORY_TYPES,
} from "./tokens";

describe("Design System Colorido Premium — tokens", () => {
  it("respeita a paleta oficial de docs/DESIGN-SYSTEM-E-TELAS.md", () => {
    expect(COLORS.purple).toBe("#7C3AED");
    expect(COLORS.coral).toBe("#FB7185");
    expect(COLORS.yellow).toBe("#FACC15");
    expect(COLORS.blue).toBe("#38BDF8");
    expect(COLORS.green).toBe("#34D399");
    expect(COLORS.lilac).toBe("#A78BFA");
    expect(COLORS.canvas).toBe("#FFFDFC");
    expect(COLORS.inkPrimary).toBe("#172554");
    expect(COLORS.inkSecondary).toBe("#64748B");
    expect(COLORS.border).toBe("#E2E8F0");
  });

  it("define ícone vetorial, rótulo e cor semântica para todas as 7 categorias (sem vermelho clínico em medicamento)", () => {
    expect(ORDERED_CATEGORY_TYPES).toHaveLength(7);
    for (const type of ORDERED_CATEGORY_TYPES) {
      const token = CATEGORY_TOKENS[type];
      expect(token.label.length).toBeGreaterThan(0);
      expect(token.shortLabel.length).toBeGreaterThan(0);
      expect(token.icon.length).toBeGreaterThan(0);
      expect(token.accentHex).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(CATEGORY_TOKENS.medication.accentHex).not.toBe(COLORS.error);
  });
});
