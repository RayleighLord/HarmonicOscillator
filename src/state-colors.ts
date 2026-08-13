import { assertQuantumNumber } from "./types";

/** Bright curve colors adapted from ScalarODEsVisualizer for use on black. */
export const EIGENSTATE_COLORS = Object.freeze([
  "#6d98e5",
  "#d8777d",
  "#4fa27f",
  "#9f79ca",
  "#55aaa7",
  "#ca7398",
  "#94aa5c",
  "#6e89a5",
  "#7b86d8",
  "#579db7",
  "#aa78b9",
  "#c26f7c",
  "#62ad8c",
  "#a96f8e",
  "#62aeb2",
  "#8995c5",
] as const);

export function eigenstateColor(n: number): string {
  assertQuantumNumber(n);
  return EIGENSTATE_COLORS[n];
}
