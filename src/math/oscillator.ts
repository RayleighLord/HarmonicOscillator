import { assertQuantumNumber } from "../types";

export { assertQuantumState as assertValidQuantumState } from "../types";

export const DEFAULT_MIN_XI = -7;
export const DEFAULT_MAX_XI = 7;
export const DEFAULT_PLOT_SAMPLE_COUNT = 701;
/** Visual magnification for phi_n on the shared y = 0 baseline. */
export const DEFAULT_EIGENSTATE_SCALE = 15;
/**
 * Visual magnification for |phi_n|^2 on the shared y = 0 baseline.
 *
 * The ground-state peak is 20 / sqrt(pi), almost exactly matching the former
 * on-screen height of 15 phi_0(0), while retaining probability-density units.
 */
export const DEFAULT_PROBABILITY_DENSITY_SCALE = 20;

const SQRT_TWO = Math.SQRT2;
const PI_TO_NEGATIVE_QUARTER = Math.pow(Math.PI, -0.25);
const LOG_SQRT_PI = 0.5 * Math.log(Math.PI);
const GAMMA_EPSILON = 4 * Number.EPSILON;
const GAMMA_MAX_ITERATIONS = 256;
const GAMMA_FPMIN = 1e-300;

export interface PlotSamplingOptions {
  readonly minXi?: number;
  readonly maxXi?: number;
  readonly sampleCount?: number;
  readonly eigenstateScale?: number;
  readonly densityScale?: number;
}

export interface OscillatorPlotSample {
  /** Dimensionless position xi = x / d. */
  readonly xi: number;
  /** V / (hbar omega). */
  readonly potential: number;
  /** The normalized dimensionless eigenfunction phi_n(xi). */
  readonly eigenfunction: number;
  /** eigenstateScale * phi_n(xi), displayed from the common y = 0 baseline. */
  readonly plottedEigenstate: number;
  /** The normalized dimensionless probability density |phi_n(xi)|^2. */
  readonly probabilityDensity: number;
  /** densityScale * |phi_n(xi)|^2, displayed from the common y = 0 baseline. */
  readonly plottedProbabilityDensity: number;
  readonly forbidden: boolean;
}

function assertFinite(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${label} must be finite.`);
  }
}

/** E_n / (hbar omega). */
export function energyInHbarOmega(n: number): number {
  assertQuantumNumber(n);
  return n + 0.5;
}

/** V(xi) / (hbar omega) for xi = x / d. */
export function potentialEnergy(xi: number): number {
  assertFinite(xi, "xi");
  return 0.5 * xi * xi;
}

/** The positive classical turning point in oscillator-length units. */
export function turningPointXi(n: number): number {
  assertQuantumNumber(n);
  return Math.sqrt(2 * n + 1);
}

/**
 * Normalized Hermite function phi_n(xi) = sqrt(d) psi_n(d xi).
 *
 * The recurrence operates directly on normalized functions, avoiding the large
 * intermediate Hermite polynomials and factorials of the closed form.
 */
export function normalizedDimensionlessEigenfunction(
  n: number,
  xi: number,
): number {
  assertQuantumNumber(n);
  assertFinite(xi, "xi");

  let phiPrevious = PI_TO_NEGATIVE_QUARTER * Math.exp(-0.5 * xi * xi);
  if (n === 0) {
    return phiPrevious;
  }

  let phiCurrent = SQRT_TWO * xi * phiPrevious;
  for (let level = 1; level < n; level += 1) {
    const phiNext =
      Math.sqrt(2 / (level + 1)) * xi * phiCurrent -
      Math.sqrt(level / (level + 1)) * phiPrevious;
    phiPrevious = phiCurrent;
    phiCurrent = phiNext;
  }

  return phiCurrent;
}

/**
 * Normalized dimensionless position probability density |phi_n(xi)|^2.
 *
 * It integrates to one over the whole real line. In physical coordinates,
 * |psi_n(x)|^2 = probabilityDensity(n, x / d) / d.
 */
export function probabilityDensity(n: number, xi: number): number {
  const eigenfunction = normalizedDimensionlessEigenfunction(n, xi);
  return eigenfunction * eigenfunction;
}

/**
 * Complementary error function evaluated through the regularized incomplete
 * gamma function. The series/continued-fraction split retains near-machine
 * precision both around the origin and in the positive tail.
 */
export function erfc(value: number): number {
  if (Number.isNaN(value)) {
    return Number.NaN;
  }
  if (value === Number.POSITIVE_INFINITY) {
    return 0;
  }
  if (value === Number.NEGATIVE_INFINITY) {
    return 2;
  }
  if (value === 0) {
    return 1;
  }

  const magnitude = Math.abs(value);
  const squared = magnitude * magnitude;
  const positiveResult = regularizedGammaQHalf(squared);
  return value < 0 ? 2 - positiveResult : positiveResult;
}

function regularizedGammaQHalf(value: number): number {
  if (value === 0) {
    return 1;
  }
  if (!Number.isFinite(value)) {
    return 0;
  }

  if (value < 1.5) {
    // Compute P(1/2, value) as a convergent series, then Q = 1 - P.
    let parameter = 0.5;
    let term = 1 / parameter;
    let sum = term;

    for (let iteration = 1; iteration <= GAMMA_MAX_ITERATIONS; iteration += 1) {
      parameter += 1;
      term *= value / parameter;
      sum += term;
      if (Math.abs(term) <= Math.abs(sum) * GAMMA_EPSILON) {
        const p =
          sum * Math.exp(-value + 0.5 * Math.log(value) - LOG_SQRT_PI);
        return Math.max(0, Math.min(1, 1 - p));
      }
    }
  } else {
    // Modified Lentz continued fraction for Q(1/2, value).
    let b = value + 0.5;
    let c = 1 / GAMMA_FPMIN;
    let d = 1 / b;
    let fraction = d;

    for (let iteration = 1; iteration <= GAMMA_MAX_ITERATIONS; iteration += 1) {
      const coefficient = -iteration * (iteration - 0.5);
      b += 2;
      d = coefficient * d + b;
      if (Math.abs(d) < GAMMA_FPMIN) {
        d = GAMMA_FPMIN;
      }
      c = b + coefficient / c;
      if (Math.abs(c) < GAMMA_FPMIN) {
        c = GAMMA_FPMIN;
      }
      d = 1 / d;
      const delta = d * c;
      fraction *= delta;

      if (Math.abs(delta - 1) <= GAMMA_EPSILON) {
        const q =
          Math.exp(-value + 0.5 * Math.log(value) - LOG_SQRT_PI) *
          fraction;
        return Math.max(0, Math.min(1, q));
      }
    }
  }

  throw new Error("erfc failed to converge.");
}

/**
 * Probability outside both classical turning points for state n.
 *
 * At a fixed boundary a, the one-sided tails obey
 * I_k(a) = I_(k-1)(a) + phi_k(a) phi_(k-1)(a) / sqrt(2k),
 * beginning with I_0(a) = erfc(a) / 2. Setting a = sqrt(2n + 1)
 * therefore gives the requested result using only a finite stable recurrence.
 */
export function forbiddenProbability(n: number): number {
  assertQuantumNumber(n);

  const boundary = turningPointXi(n);
  let oneSidedTail = 0.5 * erfc(boundary);
  let phiPrevious = normalizedDimensionlessEigenfunction(0, boundary);

  for (let level = 1; level <= n; level += 1) {
    const phiCurrent = normalizedDimensionlessEigenfunction(level, boundary);
    oneSidedTail +=
      (phiCurrent * phiPrevious) / Math.sqrt(2 * level);
    phiPrevious = phiCurrent;
  }

  return Math.max(0, Math.min(1, 2 * oneSidedTail));
}

export function samplePlot(
  n: number,
  options: PlotSamplingOptions = {},
): OscillatorPlotSample[] {
  assertQuantumNumber(n);

  const minXi = options.minXi ?? DEFAULT_MIN_XI;
  const maxXi = options.maxXi ?? DEFAULT_MAX_XI;
  const sampleCount = options.sampleCount ?? DEFAULT_PLOT_SAMPLE_COUNT;
  const eigenstateScale =
    options.eigenstateScale ?? DEFAULT_EIGENSTATE_SCALE;
  const densityScale =
    options.densityScale ?? DEFAULT_PROBABILITY_DENSITY_SCALE;

  assertFinite(minXi, "minXi");
  assertFinite(maxXi, "maxXi");
  assertFinite(eigenstateScale, "eigenstateScale");
  assertFinite(densityScale, "densityScale");
  if (eigenstateScale < 0) {
    throw new RangeError("eigenstateScale must be nonnegative.");
  }
  if (densityScale < 0) {
    throw new RangeError("densityScale must be nonnegative.");
  }
  if (maxXi <= minXi) {
    throw new RangeError("maxXi must be greater than minXi.");
  }
  if (!Number.isInteger(sampleCount) || sampleCount < 2) {
    throw new RangeError("sampleCount must be an integer of at least 2.");
  }

  const turningPoint = turningPointXi(n);
  const spacing = (maxXi - minXi) / (sampleCount - 1);

  return Array.from({ length: sampleCount }, (_, index) => {
    const xi = index === sampleCount - 1 ? maxXi : minXi + index * spacing;
    const eigenfunction = normalizedDimensionlessEigenfunction(n, xi);
    const density = eigenfunction * eigenfunction;

    return {
      xi,
      potential: potentialEnergy(xi),
      eigenfunction,
      plottedEigenstate: eigenstateScale * eigenfunction,
      probabilityDensity: density,
      plottedProbabilityDensity: densityScale * density,
      forbidden: Math.abs(xi) > turningPoint,
    };
  });
}
