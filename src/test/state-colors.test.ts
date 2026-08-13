import { describe, expect, it } from "vitest";

import { EIGENSTATE_COLORS, eigenstateColor } from "../state-colors";

describe("eigenstate colors", () => {
  it("provides one distinct color for every displayed state", () => {
    expect(EIGENSTATE_COLORS).toHaveLength(16);
    expect(new Set(EIGENSTATE_COLORS).size).toBe(16);

    EIGENSTATE_COLORS.forEach((color, n) => {
      expect(eigenstateColor(n)).toBe(color);
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });

  it("rejects unsupported states", () => {
    expect(() => eigenstateColor(-1)).toThrow(RangeError);
    expect(() => eigenstateColor(16)).toThrow(RangeError);
  });
});
