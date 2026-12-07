import { describe, expect, it } from "vitest";
import { computeScaledDimensions, extensionForPhotoMime } from "./imagePrep";

describe("imagePrep (privacidade e compressão de fotos)", () => {
  it("mantém imagens já dentro do limite e redimensiona proporcionalmente fotos grandes", () => {
    expect(computeScaledDimensions(800, 600, 1600)).toEqual({
      width: 800,
      height: 600,
    });
    expect(computeScaledDimensions(4000, 3000, 1600)).toEqual({
      width: 1600,
      height: 1200,
    });
    expect(computeScaledDimensions(1500, 3000, 1600)).toEqual({
      width: 800,
      height: 1600,
    });
  });

  it("mapeia extensões seguras para MIME types permitidos", () => {
    expect(extensionForPhotoMime("image/webp")).toBe("webp");
    expect(extensionForPhotoMime("image/jpeg")).toBe("jpg");
    expect(extensionForPhotoMime("image/png")).toBe("png");
  });
});
