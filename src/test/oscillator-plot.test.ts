import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  energyInHbarOmega,
  forbiddenProbability,
  normalizedDimensionlessEigenfunction,
  probabilityDensity,
  turningPointXi,
} from "../math/oscillator";
import {
  AXIS_ARROW_MARKER_SIZE,
  EIGENSTATE_DISPLAY_SCALE,
  ENERGY_LABEL_HEIGHT,
  ENERGY_LABEL_WIDTH,
  ENERGY_LABEL_XI,
  ENERGY_LINE_MAX_XI,
  ENERGY_LINE_MIN_XI,
  OscillatorPlot,
  PLOT_DOMAIN,
  PROBABILITY_DENSITY_DISPLAY_SCALE,
  POTENTIAL_LABEL_HEIGHT,
  POTENTIAL_LABEL_WIDTH,
  POTENTIAL_LABEL_XI,
  POTENTIAL_LABEL_Y,
  TURNING_MARKER_RADIUS,
} from "../plot";
import { EIGENSTATE_COLORS, eigenstateColor } from "../state-colors";
import {
  MAX_QUANTUM_NUMBER,
  MIN_QUANTUM_NUMBER,
  type PlotMode,
} from "../types";

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 700;
const MARGIN = Object.freeze({ top: 58, right: 58, bottom: 82, left: 84 });
const INNER_WIDTH = VIEW_WIDTH - MARGIN.left - MARGIN.right;
const INNER_HEIGHT = VIEW_HEIGHT - MARGIN.top - MARGIN.bottom;
const PLOT_MODES: readonly PlotMode[] = ["eigenstate", "probabilityDensity"];

function xToView(x: number): number {
  return (
    MARGIN.left +
    ((x - PLOT_DOMAIN.xMin) / (PLOT_DOMAIN.xMax - PLOT_DOMAIN.xMin)) * INNER_WIDTH
  );
}

function yToView(y: number): number {
  return (
    MARGIN.top +
    ((PLOT_DOMAIN.yMax - y) / (PLOT_DOMAIN.yMax - PLOT_DOMAIN.yMin)) * INNER_HEIGHT
  );
}

function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Expected an element matching ${selector}.`);
  }
  return element;
}

function numericAttribute(element: Element, attribute: string): number {
  const value = element.getAttribute(attribute);
  if (value === null) {
    throw new Error(`Expected ${element.tagName} to have ${attribute}.`);
  }
  return Number(value);
}

function pathCoordinates(path: SVGPathElement): ReadonlyArray<readonly [number, number]> {
  const data = path.getAttribute("d") ?? "";
  const number = "-?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?";
  const matcher = new RegExp(`[ML](${number}),(${number})`, "gi");
  return [...data.matchAll(matcher)].map((match) => [Number(match[1]), Number(match[2])] as const);
}

function expectedCurveValue(mode: PlotMode, n: number, xi: number): number {
  return mode === "eigenstate"
    ? EIGENSTATE_DISPLAY_SCALE * normalizedDimensionlessEigenfunction(n, xi)
    : PROBABILITY_DENSITY_DISPLAY_SCALE * probabilityDensity(n, xi);
}

describe("OscillatorPlot", () => {
  let host: HTMLDivElement;
  let plot: OscillatorPlot | null;

  beforeEach(() => {
    document.body.replaceChildren();
    host = document.createElement("div");
    document.body.append(host);
    plot = null;
  });

  afterEach(() => {
    plot?.destroy();
    document.body.replaceChildren();
  });

  it("defaults to a minimally labelled signed eigenstate plot", () => {
    plot = new OscillatorPlot(host, { state: { n: 0 } });

    expect(PLOT_DOMAIN).toEqual({ xMin: -7, xMax: 7, yMin: -10.5, yMax: 17.5 });
    expect(EIGENSTATE_DISPLAY_SCALE).toBe(15);
    expect(PROBABILITY_DENSITY_DISPLAY_SCALE).toBe(20);
    expect(ENERGY_LINE_MIN_XI).toBe(-6);
    expect(ENERGY_LINE_MAX_XI).toBe(6);
    expect(ENERGY_LABEL_XI).toBe(6.12);
    expect(ENERGY_LABEL_WIDTH).toBe(48);
    expect(ENERGY_LABEL_HEIGHT).toBe(40);
    expect(POTENTIAL_LABEL_XI).toBe(4.65);
    expect(POTENTIAL_LABEL_XI - Math.sqrt(2 * POTENTIAL_LABEL_Y)).toBeGreaterThan(0.4);
    expect(POTENTIAL_LABEL_Y).toBe(9);
    expect(POTENTIAL_LABEL_WIDTH).toBe(64);
    expect(POTENTIAL_LABEL_HEIGHT).toBe(40);
    expect(TURNING_MARKER_RADIUS).toBe(3.5);
    expect(host.dataset.oscillatorPlot).toBe("true");
    expect(host.dataset.plotMode).toBe("eigenstate");
    expect(plot.getMode()).toBe("eigenstate");

    const svg = required<SVGSVGElement>(host, "svg[data-plot-svg]");
    expect(host.querySelectorAll("svg[data-plot-svg]")).toHaveLength(1);
    expect(svg.getAttribute("viewBox")).toBe("0 0 1000 700");
    expect(svg.dataset.plotMode).toBe("eigenstate");
    expect(svg.querySelector("title")?.textContent).toContain("eigenstate");
    expect(svg.querySelector("desc")?.textContent).toContain("State n 0");

    const energyLabel = required<SVGForeignObjectElement>(svg, "foreignObject[data-energy-label]");
    const energyLabelMath = required<HTMLElement>(
      energyLabel,
      '.energy-label-math[data-plot-math-label="energy"]',
    );
    const potentialLabel = required<SVGForeignObjectElement>(svg, "foreignObject[data-potential-label]");
    const potentialLabelMath = required<HTMLElement>(
      potentialLabel,
      '.potential-label-math[data-plot-math-label="potential"]',
    );
    expect(svg.querySelectorAll("text")).toHaveLength(0);
    expect(svg.querySelectorAll("foreignObject")).toHaveLength(2);
    expect(energyLabelMath.textContent).toBe("E");
    expect(energyLabelMath.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(energyLabel.getAttribute("aria-hidden")).toBe("true");
    expect(numericAttribute(energyLabel, "x")).toBeCloseTo(xToView(ENERGY_LABEL_XI), 3);
    expect(numericAttribute(energyLabel, "width")).toBe(ENERGY_LABEL_WIDTH);
    expect(numericAttribute(energyLabel, "height")).toBe(ENERGY_LABEL_HEIGHT);
    expect(potentialLabelMath.textContent).toBe("V(x)");
    expect(potentialLabelMath.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(potentialLabel.getAttribute("aria-hidden")).toBe("true");
    expect(numericAttribute(potentialLabel, "x")).toBeCloseTo(xToView(POTENTIAL_LABEL_XI), 3);
    expect(numericAttribute(potentialLabel, "y")).toBeCloseTo(
      yToView(POTENTIAL_LABEL_Y) - POTENTIAL_LABEL_HEIGHT / 2,
      3,
    );

    const potential = required<SVGPathElement>(svg, "[data-potential-path]");
    const energyLine = required<SVGLineElement>(svg, "[data-energy-line]");
    const curve = required<SVGPathElement>(svg, '[data-state-curve-path="true"]');
    const markers = svg.querySelectorAll<SVGCircleElement>("[data-turning-marker]");
    expect(pathCoordinates(potential)).toHaveLength(561);
    expect(pathCoordinates(curve)).toHaveLength(673);
    expect(curve.dataset.curveMode).toBe("eigenstate");
    expect(curve.dataset.eigenstatePath).toBe("true");
    expect(curve.dataset.probabilityDensityPath).toBeUndefined();
    expect(curve.classList.contains("state-curve-path")).toBe(true);
    expect(curve.classList.contains("eigenstate-path")).toBe(true);
    expect(svg.querySelectorAll("[data-state-curve-path]")).toHaveLength(1);
    expect(svg.querySelectorAll("[data-energy-line]")).toHaveLength(1);
    expect(markers).toHaveLength(2);
    expect(energyLine.getAttribute("style")).toContain("stroke: var(--state-color)");
    expect(numericAttribute(energyLine, "x1")).toBeCloseTo(xToView(ENERGY_LINE_MIN_XI), 3);
    expect(numericAttribute(energyLine, "x2")).toBeCloseTo(xToView(ENERGY_LINE_MAX_XI), 3);
    expect(numericAttribute(energyLabel, "x")).toBeGreaterThan(numericAttribute(energyLine, "x2"));
    expect(MARGIN.left + INNER_WIDTH - numericAttribute(energyLine, "x2")).toBeLessThan(65);
    expect(curve.getAttribute("style")).toContain("stroke: var(--state-color)");
    for (const marker of markers) {
      expect(marker.getAttribute("style")).toContain("fill: var(--state-color)");
      expect(numericAttribute(marker, "r")).toBe(TURNING_MARKER_RADIUS);
    }
    expect(energyLine.compareDocumentPosition(curve) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);

    const axisArrow = required<SVGMarkerElement>(svg, "[data-axis-arrow]");
    expect(numericAttribute(axisArrow, "markerWidth")).toBe(AXIS_ARROW_MARKER_SIZE);
    expect(numericAttribute(axisArrow, "markerHeight")).toBe(AXIS_ARROW_MARKER_SIZE);
    expect(AXIS_ARROW_MARKER_SIZE).toBe(18);
    const xAxis = required<SVGLineElement>(svg, '[data-plot-axis="x"]');
    const yAxis = required<SVGLineElement>(svg, '[data-plot-axis="y"]');
    expect(xAxis.getAttribute("marker-end")).toBe("url(#oscillator-plot-axis-arrow)");
    expect(yAxis.getAttribute("marker-end")).toBe("url(#oscillator-plot-axis-arrow)");
    expect(numericAttribute(xAxis, "x1")).toBeCloseTo(MARGIN.left, 3);
    expect(numericAttribute(xAxis, "x2")).toBeCloseTo(MARGIN.left + INNER_WIDTH, 3);
    expect(numericAttribute(xAxis, "y1")).toBeCloseTo(yToView(0), 3);
    expect(numericAttribute(yAxis, "x1")).toBeCloseTo(xToView(0), 3);
    expect(numericAttribute(yAxis, "y1")).toBeCloseTo(MARGIN.top + INNER_HEIGHT, 3);
    expect(numericAttribute(yAxis, "y2")).toBeCloseTo(MARGIN.top, 3);
    expect(svg.querySelectorAll(".plot-grid, [data-forbidden-region], [data-turning-line]")).toHaveLength(0);
  });

  it("switches modes without replacing retained geometry", () => {
    plot = new OscillatorPlot(host, { state: { n: 3 }, mode: "eigenstate" });
    const svg = required<SVGSVGElement>(host, "svg[data-plot-svg]");
    const curve = required<SVGPathElement>(svg, "[data-state-curve-path]");
    const potential = required<SVGPathElement>(svg, "[data-potential-path]");
    const energyLine = required<SVGLineElement>(svg, "[data-energy-line]");
    const leftMarker = required<SVGCircleElement>(svg, '[data-turning-marker="left"]');
    const eigenstatePath = curve.getAttribute("d");
    const potentialPath = potential.getAttribute("d");
    const energyY = energyLine.getAttribute("y1");
    const turningX = leftMarker.getAttribute("cx");

    plot.setMode("probabilityDensity");
    expect(plot.getMode()).toBe("probabilityDensity");
    expect(host.querySelector("svg")).toBe(svg);
    expect(required(svg, "[data-state-curve-path]")).toBe(curve);
    expect(required(svg, "[data-potential-path]")).toBe(potential);
    expect(required(svg, "[data-energy-line]")).toBe(energyLine);
    expect(required(svg, '[data-turning-marker="left"]')).toBe(leftMarker);
    expect(curve.getAttribute("d")).not.toBe(eigenstatePath);
    expect(potential.getAttribute("d")).toBe(potentialPath);
    expect(energyLine.getAttribute("y1")).toBe(energyY);
    expect(leftMarker.getAttribute("cx")).toBe(turningX);
    expect(host.dataset.plotMode).toBe("probabilityDensity");
    expect(svg.dataset.plotMode).toBe("probabilityDensity");
    expect(curve.dataset.curveMode).toBe("probabilityDensity");
    expect(curve.dataset.probabilityDensityPath).toBe("true");
    expect(curve.dataset.eigenstatePath).toBeUndefined();
    expect(curve.classList.contains("probability-density-path")).toBe(true);
    expect(curve.classList.contains("eigenstate-path")).toBe(false);
    expect(svg.getAttribute("aria-label")).toBe("Oscillator probability density n = 3");
    expect(svg.querySelector("desc")?.textContent).toContain("probability density");

    plot.setMode("eigenstate");
    expect(required(svg, "[data-state-curve-path]")).toBe(curve);
    expect(curve.getAttribute("d")).toBe(eigenstatePath);
    expect(curve.dataset.eigenstatePath).toBe("true");
    expect(curve.dataset.probabilityDensityPath).toBeUndefined();
    expect(svg.getAttribute("aria-label")).toBe("Oscillator eigenstate n = 3");

    expect(() => plot?.setMode("phase" as PlotMode)).toThrow(RangeError);
    expect(plot.getMode()).toBe("eigenstate");
    expect(curve.getAttribute("d")).toBe(eigenstatePath);
  });

  it("renders exact finite curves for both modes and every state", () => {
    plot = new OscillatorPlot(host, { state: { n: 0 } });
    const svg = required<SVGSVGElement>(host, "svg[data-plot-svg]");
    const potential = required<SVGPathElement>(svg, "[data-potential-path]");
    const energyLine = required<SVGLineElement>(svg, "[data-energy-line]");
    const energyLabel = required<SVGForeignObjectElement>(svg, "[data-energy-label]");
    const potentialLabel = required<SVGForeignObjectElement>(svg, "[data-potential-label]");
    const curve = required<SVGPathElement>(svg, "[data-state-curve-path]");
    const leftMarker = required<SVGCircleElement>(svg, '[data-turning-marker="left"]');
    const rightMarker = required<SVGCircleElement>(svg, '[data-turning-marker="right"]');
    const potentialData = potential.getAttribute("d");
    const pathsByMode = new Map<PlotMode, Set<string>>(
      PLOT_MODES.map((mode) => [mode, new Set<string>()]),
    );
    const stateColors = new Set<string>();
    const energyLineStarts = new Set<number>();
    const energyLineEnds = new Set<number>();

    for (const mode of PLOT_MODES) {
      plot.setMode(mode);
      for (let n = MIN_QUANTUM_NUMBER; n <= MAX_QUANTUM_NUMBER; n += 1) {
        plot.setState({ n });

        expect(host.querySelector("svg")).toBe(svg);
        expect(required(svg, "[data-potential-path]")).toBe(potential);
        expect(required(svg, "[data-energy-line]")).toBe(energyLine);
        expect(required(svg, "[data-energy-label]")).toBe(energyLabel);
        expect(required(svg, "[data-potential-label]")).toBe(potentialLabel);
        expect(required(svg, "[data-state-curve-path]")).toBe(curve);
        expect(required(svg, '[data-turning-marker="left"]')).toBe(leftMarker);
        expect(required(svg, '[data-turning-marker="right"]')).toBe(rightMarker);
        expect(potential.getAttribute("d")).toBe(potentialData);

        const color = eigenstateColor(n);
        stateColors.add(color);
        expect(host.dataset.stateN).toBe(String(n));
        expect(host.dataset.stateColor).toBe(color);
        expect(host.dataset.plotMode).toBe(mode);
        expect(host.style.getPropertyValue("--state-color")).toBe(color);
        expect(svg.dataset.stateColor).toBe(color);
        expect(svg.dataset.plotMode).toBe(mode);
        expect(svg.style.getPropertyValue("--state-color")).toBe(color);
        expect(plot.getState()).toEqual({ n });
        expect(plot.getMode()).toBe(mode);

        const energy = energyInHbarOmega(n);
        const turningPoint = turningPointXi(n);
        const expectedLeftX = xToView(-turningPoint);
        const expectedRightX = xToView(turningPoint);
        const expectedEnergyY = yToView(energy);
        expect(Number(host.dataset.energy)).toBe(energy);
        expect(Number(host.dataset.turningPoint)).toBeCloseTo(turningPoint, 11);
        expect(Number(host.dataset.forbiddenProbability)).toBeCloseTo(forbiddenProbability(n), 11);
        expect(numericAttribute(energyLine, "x1")).toBeCloseTo(xToView(ENERGY_LINE_MIN_XI), 3);
        expect(numericAttribute(energyLine, "x2")).toBeCloseTo(xToView(ENERGY_LINE_MAX_XI), 3);
        energyLineStarts.add(numericAttribute(energyLine, "x1"));
        energyLineEnds.add(numericAttribute(energyLine, "x2"));
        expect(numericAttribute(energyLine, "x1")).toBeLessThanOrEqual(expectedLeftX);
        expect(numericAttribute(energyLine, "x2")).toBeGreaterThanOrEqual(expectedRightX);
        expect(numericAttribute(energyLine, "y1")).toBeCloseTo(expectedEnergyY, 3);
        expect(numericAttribute(energyLine, "y2")).toBeCloseTo(expectedEnergyY, 3);
        expect(numericAttribute(energyLabel, "x")).toBeCloseTo(xToView(ENERGY_LABEL_XI), 3);
        expect(numericAttribute(energyLabel, "y") + numericAttribute(energyLabel, "height") / 2)
          .toBeCloseTo(expectedEnergyY, 3);
        expect(numericAttribute(potentialLabel, "x")).toBeCloseTo(xToView(POTENTIAL_LABEL_XI), 3);
        expect(numericAttribute(potentialLabel, "y")).toBeCloseTo(
          yToView(POTENTIAL_LABEL_Y) - POTENTIAL_LABEL_HEIGHT / 2,
          3,
        );
        expect(numericAttribute(leftMarker, "cx")).toBeCloseTo(expectedLeftX, 3);
        expect(numericAttribute(rightMarker, "cx")).toBeCloseTo(expectedRightX, 3);
        expect(numericAttribute(leftMarker, "cy")).toBeCloseTo(expectedEnergyY, 3);
        expect(numericAttribute(rightMarker, "cy")).toBeCloseTo(expectedEnergyY, 3);

        const curveData = curve.getAttribute("d") ?? "";
        pathsByMode.get(mode)?.add(curveData);
        const coordinates = pathCoordinates(curve);
        expect(coordinates).toHaveLength(673);
        expect(coordinates[0]?.[0]).toBeCloseTo(MARGIN.left, 3);
        expect(coordinates.at(-1)?.[0]).toBeCloseTo(MARGIN.left + INNER_WIDTH, 3);
        expect(coordinates.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
        coordinates.forEach(([, plottedY], index) => {
          const xi =
            PLOT_DOMAIN.xMin +
            ((PLOT_DOMAIN.xMax - PLOT_DOMAIN.xMin) * index) / (coordinates.length - 1);
          expect(plottedY).toBeCloseTo(yToView(expectedCurveValue(mode, n, xi)), 2);
        });

        const baselineY = yToView(0);
        if (mode === "probabilityDensity") {
          expect(coordinates.every(([, y]) => y <= baselineY + 0.001)).toBe(true);
          expect(curve.dataset.probabilityDensityPath).toBe("true");
          expect(curve.dataset.eigenstatePath).toBeUndefined();
        } else {
          expect(curve.dataset.eigenstatePath).toBe("true");
          expect(curve.dataset.probabilityDensityPath).toBeUndefined();
          if (n > 0) {
            expect(coordinates.some(([, y]) => y < baselineY - 1)).toBe(true);
            expect(coordinates.some(([, y]) => y > baselineY + 1)).toBe(true);
          }
        }

        const centerCoordinate = coordinates[(coordinates.length - 1) / 2];
        expect(centerCoordinate?.[0]).toBeCloseTo(xToView(0), 3);
        expect(centerCoordinate?.[1]).toBeCloseTo(yToView(expectedCurveValue(mode, n, 0)), 2);
        expect(Math.abs((coordinates[0]?.[1] ?? baselineY) - baselineY)).toBeLessThan(1.2);
        expect(Math.abs((coordinates.at(-1)?.[1] ?? baselineY) - baselineY)).toBeLessThan(1.2);

        const curveName = mode === "eigenstate" ? "eigenstate" : "probability density";
        expect(svg.getAttribute("aria-label")).toBe(`Oscillator ${curveName} n = ${n}`);
        expect(svg.querySelector("desc")?.textContent).toContain(`State n ${n}`);
        expect(svg.querySelector("desc")?.textContent).toContain(curveName);
        expect(svg.querySelector("desc")?.textContent).toContain("fixed y equals zero baseline");
        expect(svg.querySelector("desc")?.textContent).toContain(
          `${(forbiddenProbability(n) * 100).toFixed(2)} percent`,
        );
      }
    }

    expect(pathsByMode.get("eigenstate")?.size).toBe(16);
    expect(pathsByMode.get("probabilityDensity")?.size).toBe(16);
    expect(stateColors).toEqual(new Set(EIGENSTATE_COLORS));
    expect(energyLineStarts.size).toBe(1);
    expect(energyLineEnds.size).toBe(1);
  });

  it("rejects invalid inputs and completely cleans up retained host state", () => {
    expect(
      () => new OscillatorPlot(host, { state: { n: 0 }, mode: "invalid" as PlotMode }),
    ).toThrow(RangeError);
    expect(host.childElementCount).toBe(0);

    plot = new OscillatorPlot(host, { state: { n: 2 }, mode: "probabilityDensity" });
    const colorBefore = host.dataset.stateColor;
    const curveBefore = required<SVGPathElement>(host, "[data-state-curve-path]").getAttribute("d");

    expect(() => plot?.setState({ n: MAX_QUANTUM_NUMBER + 1 })).toThrow(RangeError);
    expect(plot.getState()).toEqual({ n: 2 });
    expect(plot.getMode()).toBe("probabilityDensity");
    expect(host.dataset.stateColor).toBe(colorBefore);
    expect(required(host, "[data-state-curve-path]").getAttribute("d")).toBe(curveBefore);

    plot.destroy();
    plot = null;
    expect(host.childElementCount).toBe(0);
    expect(host.hasAttribute("data-oscillator-plot")).toBe(false);
    expect(host.dataset.plotMode).toBeUndefined();
    expect(host.dataset.stateN).toBeUndefined();
    expect(host.dataset.energy).toBeUndefined();
    expect(host.dataset.turningPoint).toBeUndefined();
    expect(host.dataset.forbiddenProbability).toBeUndefined();
    expect(host.dataset.stateColor).toBeUndefined();
    expect(host.style.getPropertyValue("--state-color")).toBe("");
  });
});
