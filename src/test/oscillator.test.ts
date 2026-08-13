import { describe, expect, it } from "vitest";

import {
  assertPlotMode,
  assertQuantumNumber,
  assertQuantumState,
  isValidPlotMode,
  isValidQuantumNumber,
  isValidQuantumState,
  MAX_QUANTUM_NUMBER,
} from "../types";
import {
  DEFAULT_EIGENSTATE_SCALE,
  DEFAULT_PROBABILITY_DENSITY_SCALE,
  energyInHbarOmega,
  erfc,
  forbiddenProbability,
  normalizedDimensionlessEigenfunction,
  potentialEnergy,
  probabilityDensity,
  samplePlot,
  turningPointXi,
} from "../math/oscillator";

function integrateSimpson(
  integrand: (value: number) => number,
  lower: number,
  upper: number,
  evenIntervals = 20_000,
): number {
  const spacing = (upper - lower) / evenIntervals;
  let sum = integrand(lower) + integrand(upper);

  for (let index = 1; index < evenIntervals; index += 1) {
    sum += (index % 2 === 0 ? 2 : 4) * integrand(lower + index * spacing);
  }

  return (spacing / 3) * sum;
}

function countNodes(n: number): number {
  const samples = 24_001;
  const lower = -5;
  const spacing = 10 / (samples - 1);
  const zeroTolerance = 1e-10;
  let previousSign = 0;
  let nodes = 0;

  for (let index = 0; index < samples; index += 1) {
    const value = normalizedDimensionlessEigenfunction(
      n,
      lower + index * spacing,
    );
    if (Math.abs(value) <= zeroTolerance) {
      continue;
    }

    const sign = Math.sign(value);
    if (previousSign !== 0 && sign !== previousSign) {
      nodes += 1;
    }
    previousSign = sign;
  }

  return nodes;
}

describe("quantum-state validation", () => {
  it("accepts exactly the two supported plot modes", () => {
    expect(isValidPlotMode("eigenstate")).toBe(true);
    expect(isValidPlotMode("probabilityDensity")).toBe(true);
    expect(isValidPlotMode("probability-density")).toBe(false);
    expect(isValidPlotMode(undefined)).toBe(false);

    expect(() => assertPlotMode("eigenstate")).not.toThrow();
    expect(() => assertPlotMode("probabilityDensity")).not.toThrow();
    expect(() => assertPlotMode("wavefunction")).toThrow(RangeError);
  });

  it("accepts exactly the supported integer quantum numbers", () => {
    expect(isValidQuantumNumber(0)).toBe(true);
    expect(isValidQuantumNumber(15)).toBe(true);
    expect(isValidQuantumNumber(-1)).toBe(false);
    expect(isValidQuantumNumber(16)).toBe(false);
    expect(isValidQuantumNumber(2.5)).toBe(false);
    expect(isValidQuantumNumber(Number.NaN)).toBe(false);
    expect(isValidQuantumNumber("2")).toBe(false);

    expect(() => assertQuantumNumber(0)).not.toThrow();
    expect(() => assertQuantumNumber(15)).not.toThrow();
    expect(() => assertQuantumNumber(16)).toThrow(RangeError);
  });

  it("validates quantum-state objects", () => {
    expect(isValidQuantumState({ n: 3 })).toBe(true);
    expect(isValidQuantumState({ n: -1 })).toBe(false);
    expect(isValidQuantumState(null)).toBe(false);
    expect(() => assertQuantumState({ n: 15 })).not.toThrow();
    expect(() => assertQuantumState({ n: 16 })).toThrow(RangeError);
  });
});

describe("oscillator energies and geometry", () => {
  it("uses hbar-omega units", () => {
    expect(energyInHbarOmega(0)).toBe(0.5);
    expect(energyInHbarOmega(3)).toBe(3.5);
    expect(energyInHbarOmega(15)).toBe(15.5);
  });

  it("computes potential energy and classical turning points", () => {
    expect(potentialEnergy(-2)).toBe(2);
    expect(potentialEnergy(0)).toBe(0);
    expect(turningPointXi(0)).toBe(1);
    expect(turningPointXi(2)).toBeCloseTo(Math.sqrt(5), 14);
    expect(turningPointXi(15)).toBeCloseTo(Math.sqrt(31), 14);
  });
});

describe("normalized Hermite functions", () => {
  it("matches low-order closed-form values", () => {
    const phiZeroAtZero = Math.pow(Math.PI, -0.25);
    expect(normalizedDimensionlessEigenfunction(0, 0)).toBeCloseTo(
      phiZeroAtZero,
      14,
    );
    expect(normalizedDimensionlessEigenfunction(1, 0)).toBe(0);
    expect(normalizedDimensionlessEigenfunction(2, 0)).toBeCloseTo(
      -phiZeroAtZero / Math.SQRT2,
      14,
    );

    const expectedPhiOneAtOne =
      Math.SQRT2 * phiZeroAtZero * Math.exp(-0.5);
    expect(normalizedDimensionlessEigenfunction(1, 1)).toBeCloseTo(
      expectedPhiOneAtOne,
      14,
    );
  });

  it("is normalized for every displayed state", () => {
    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      const norm = integrateSimpson(
        (xi) => normalizedDimensionlessEigenfunction(n, xi) ** 2,
        -10,
        10,
      );
      expect(norm, `normalization for n=${n}`).toBeCloseTo(1, 9);
    }
  });

  it("has parity (-1)^n", () => {
    const positions = [0.17, 0.63, 1.4, 2.75];
    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      for (const xi of positions) {
        const expected =
          (n % 2 === 0 ? 1 : -1) *
          normalizedDimensionlessEigenfunction(n, xi);
        expect(
          normalizedDimensionlessEigenfunction(n, -xi),
          `parity for n=${n} at xi=${xi}`,
        ).toBeCloseTo(expected, 13);
      }
    }
  });

  it("has exactly n real nodes", () => {
    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      expect(countNodes(n), `node count for n=${n}`).toBe(n);
    }
  });
});

describe("probability density", () => {
  it("is exactly the squared normalized eigenfunction", () => {
    const phiZeroAtZero = Math.pow(Math.PI, -0.25);
    expect(probabilityDensity(0, 0)).toBeCloseTo(1 / Math.sqrt(Math.PI), 14);
    expect(probabilityDensity(0, 0)).toBeCloseTo(phiZeroAtZero ** 2, 14);
    expect(probabilityDensity(1, 1)).toBeCloseTo(
      (2 * Math.exp(-1)) / Math.sqrt(Math.PI),
      14,
    );

    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      for (const xi of [-4.2, -0.7, 0, 1.3, 5.1]) {
        expect(probabilityDensity(n, xi)).toBeCloseTo(
          normalizedDimensionlessEigenfunction(n, xi) ** 2,
          14,
        );
      }
    }
  });

  it("is nonnegative, even, and normalized for every displayed state", () => {
    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      for (const xi of [0, 0.17, 0.63, 1.4, 2.75, 6.5]) {
        const density = probabilityDensity(n, xi);
        expect(
          density,
          `nonnegativity for n=${n} at xi=${xi}`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          probabilityDensity(n, -xi),
          `even parity for n=${n} at xi=${xi}`,
        ).toBeCloseTo(density, 13);
      }

      const norm = integrateSimpson(
        (xi) => probabilityDensity(n, xi),
        -10,
        10,
      );
      expect(norm, `density normalization for n=${n}`).toBeCloseTo(1, 9);
    }
  });

  it("vanishes at the eigenfunction nodes without changing sign", () => {
    const roots = [
      [1, 0],
      [2, -1 / Math.SQRT2],
      [2, 1 / Math.SQRT2],
      [3, -Math.sqrt(3 / 2)],
      [3, 0],
      [3, Math.sqrt(3 / 2)],
    ] as const;

    for (const [n, root] of roots) {
      expect(probabilityDensity(n, root), `node n=${n}, xi=${root}`).toBeCloseTo(
        0,
        13,
      );
      expect(probabilityDensity(n, root - 1e-4)).toBeGreaterThanOrEqual(0);
      expect(probabilityDensity(n, root + 1e-4)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("forbidden-region probability", () => {
  it("evaluates erfc accurately on both sides of the origin", () => {
    expect(erfc(0)).toBe(1);
    expect(erfc(1)).toBeCloseTo(0.15729920705028513, 14);
    expect(erfc(2)).toBeCloseTo(0.004677734981047266, 14);
    expect(erfc(-1)).toBeCloseTo(1.8427007929497148, 14);
  });

  it.each([
    [0, 0.1572992070503],
    [2, 0.0950694348857],
    [7, 0.0670312787907],
    [8, 0.0643863402818],
    [9, 0.0621190773244],
    [10, 0.0601438144906],
    [11, 0.0584002552974],
    [12, 0.0568444891746],
    [13, 0.0554436290989],
    [14, 0.0541724600722],
    [15, 0.0530112609895],
  ])("matches the benchmark for n=%i", (n, expected) => {
    expect(forbiddenProbability(n)).toBeCloseTo(expected, 12);
  });

  it("returns finite probabilities for every displayed state", () => {
    for (let n = 0; n <= MAX_QUANTUM_NUMBER; n += 1) {
      const probability = forbiddenProbability(n);
      expect(Number.isFinite(probability)).toBe(true);
      expect(probability).toBeGreaterThan(0);
      expect(probability).toBeLessThan(1);
    }
  });
});

describe("plot sampling", () => {
  it("uses the expanded default domain and both display scales", () => {
    const samples = samplePlot(15);

    expect(samples).toHaveLength(701);
    expect(samples[0]?.xi).toBe(-7);
    expect(samples.at(-1)?.xi).toBe(7);
    const center = samples[(samples.length - 1) / 2];
    expect(DEFAULT_EIGENSTATE_SCALE).toBe(15);
    expect(DEFAULT_PROBABILITY_DENSITY_SCALE).toBe(20);
    expect(center?.plottedEigenstate).toBeCloseTo(
      15 * normalizedDimensionlessEigenfunction(15, 0),
      14,
    );
    expect(center?.plottedProbabilityDensity).toBeCloseTo(
      20 * probabilityDensity(15, 0),
      14,
    );
  });

  it("samples the requested domain and display transform", () => {
    const samples = samplePlot(3, {
      minXi: -2,
      maxXi: 2,
      sampleCount: 5,
      eigenstateScale: 1.25,
      densityScale: 0.6,
    });

    expect(samples).toHaveLength(5);
    expect(samples[0]?.xi).toBe(-2);
    expect(samples.at(-1)?.xi).toBe(2);
    for (const sample of samples) {
      expect(Object.values(sample).every((value) =>
        typeof value === "boolean" || Number.isFinite(value),
      )).toBe(true);
      expect(sample.potential).toBeCloseTo(0.5 * sample.xi ** 2, 14);
      expect(sample.eigenfunction).toBeCloseTo(
        normalizedDimensionlessEigenfunction(3, sample.xi),
        14,
      );
      expect(sample.plottedEigenstate).toBeCloseTo(
        1.25 * sample.eigenfunction,
        14,
      );
      expect(sample.probabilityDensity).toBeGreaterThanOrEqual(0);
      expect(sample.probabilityDensity).toBeCloseTo(
        sample.eigenfunction ** 2,
        14,
      );
      expect(sample.plottedProbabilityDensity).toBeCloseTo(
        0.6 * sample.probabilityDensity,
        14,
      );
    }
  });

  it("marks only points beyond the turning points as forbidden", () => {
    const samples = samplePlot(0, {
      minXi: -2,
      maxXi: 2,
      sampleCount: 5,
    });

    expect(samples.map(({ forbidden }) => forbidden)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ]);
  });

  it("rejects invalid sampling requests", () => {
    expect(() => samplePlot(16)).toThrow(RangeError);
    expect(() => samplePlot(0, { minXi: 1, maxXi: 1 })).toThrow(RangeError);
    expect(() => samplePlot(0, { sampleCount: 1 })).toThrow(RangeError);
    expect(() => samplePlot(0, { eigenstateScale: -1 })).toThrow(RangeError);
    expect(() => samplePlot(0, { densityScale: -1 })).toThrow(RangeError);
    expect(() =>
      samplePlot(0, { eigenstateScale: Number.POSITIVE_INFINITY }),
    ).toThrow(RangeError);
    expect(() =>
      samplePlot(0, { densityScale: Number.NaN }),
    ).toThrow(RangeError);
  });
});
