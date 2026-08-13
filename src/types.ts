export const MIN_QUANTUM_NUMBER = 0 as const;
export const MAX_QUANTUM_NUMBER = 15 as const;

export type QuantumNumber =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15;

export const PLOT_MODES = ["eigenstate", "probabilityDensity"] as const;

export type PlotMode = (typeof PLOT_MODES)[number];

export interface QuantumState {
  /** Runtime validation restricts accepted values to integer states 0 through 15. */
  readonly n: number;
}

export interface AppState {
  readonly selectedState: QuantumState;
  readonly plotMode: PlotMode;
  readonly uiHidden: boolean;
}

export function isValidPlotMode(value: unknown): value is PlotMode {
  return value === "eigenstate" || value === "probabilityDensity";
}

export function assertPlotMode(
  value: unknown,
  label = "Plot mode",
): asserts value is PlotMode {
  if (!isValidPlotMode(value)) {
    throw new RangeError(
      `${label} must be either "eigenstate" or "probabilityDensity".`,
    );
  }
}

export function isValidQuantumNumber(value: unknown): value is QuantumNumber {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_QUANTUM_NUMBER &&
    value <= MAX_QUANTUM_NUMBER
  );
}

export function assertQuantumNumber(
  value: unknown,
  label = "Quantum number n",
): asserts value is QuantumNumber {
  if (!isValidQuantumNumber(value)) {
    throw new RangeError(
      `${label} must be an integer from ${MIN_QUANTUM_NUMBER} through ${MAX_QUANTUM_NUMBER}.`,
    );
  }
}

export function isValidQuantumState(value: unknown): value is QuantumState {
  if (typeof value !== "object" || value === null || !("n" in value)) {
    return false;
  }

  return isValidQuantumNumber(value.n);
}

export function assertQuantumState(
  value: unknown,
): asserts value is QuantumState {
  if (!isValidQuantumState(value)) {
    throw new RangeError(
      `Quantum state must contain an integer n from ${MIN_QUANTUM_NUMBER} through ${MAX_QUANTUM_NUMBER}.`,
    );
  }
}
