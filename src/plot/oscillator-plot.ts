import {
  assertValidQuantumState,
  DEFAULT_EIGENSTATE_SCALE,
  DEFAULT_PROBABILITY_DENSITY_SCALE,
  energyInHbarOmega,
  forbiddenProbability,
  normalizedDimensionlessEigenfunction,
  potentialEnergy,
  probabilityDensity,
  turningPointXi,
} from "../math/oscillator";
import { eigenstateColor } from "../state-colors";
import { assertPlotMode } from "../types";
import type { PlotMode, QuantumState } from "../types";

const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";

export const PLOT_DOMAIN = Object.freeze({
  xMin: -7,
  xMax: 7,
  yMin: -10.5,
  yMax: 17.5,
});

export const EIGENSTATE_DISPLAY_SCALE = DEFAULT_EIGENSTATE_SCALE;
export const PROBABILITY_DENSITY_DISPLAY_SCALE = DEFAULT_PROBABILITY_DENSITY_SCALE;
export const ENERGY_LINE_MIN_XI = -6;
export const ENERGY_LINE_MAX_XI = 6;
export const ENERGY_LABEL_XI = 6.12;
export const ENERGY_LABEL_WIDTH = 48;
export const ENERGY_LABEL_HEIGHT = 40;
export const POTENTIAL_LABEL_XI = 4.65;
export const POTENTIAL_LABEL_Y = 9;
export const POTENTIAL_LABEL_WIDTH = 64;
export const POTENTIAL_LABEL_HEIGHT = 40;
export const AXIS_ARROW_MARKER_SIZE = 18;
export const TURNING_MARKER_RADIUS = 3.5;

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 700;
const MARGIN = Object.freeze({ top: 58, right: 58, bottom: 82, left: 84 });
const INNER_WIDTH = VIEW_WIDTH - MARGIN.left - MARGIN.right;
const INNER_HEIGHT = VIEW_HEIGHT - MARGIN.top - MARGIN.bottom;
const AXIS_ARROW_ID = "oscillator-plot-axis-arrow";

export interface OscillatorPlotOptions {
  state: QuantumState;
  mode?: PlotMode;
}

function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function htmlElement<K extends keyof HTMLElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number> = {},
): HTMLElementTagNameMap[K] {
  const element = document.createElementNS(XHTML_NS, name) as HTMLElementTagNameMap[K];
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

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

function fixed(value: number): string {
  return value.toFixed(3).replace(/\.000$/, "");
}

function sampledPath(
  start: number,
  end: number,
  samples: number,
  yAt: (x: number) => number,
): string {
  const commands: string[] = [];
  for (let index = 0; index < samples; index += 1) {
    const fraction = samples === 1 ? 0 : index / (samples - 1);
    const x = start + (end - start) * fraction;
    const y = yAt(x);
    commands.push(`${index === 0 ? "M" : "L"}${fixed(xToView(x))},${fixed(yToView(y))}`);
  }
  return commands.join(" ");
}

/**
 * Retained SVG renderer for the dimensionless oscillator potential and one
 * exact state curve. State and plot-mode changes update existing geometry
 * instead of replacing the SVG or its paths.
 */
export class OscillatorPlot {
  private readonly host: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly title: SVGTitleElement;
  private readonly description: SVGDescElement;
  private readonly energyLine: SVGLineElement;
  private readonly energyLabel: SVGForeignObjectElement;
  private readonly potentialLabel: SVGForeignObjectElement;
  private readonly leftTurningMarker: SVGCircleElement;
  private readonly rightTurningMarker: SVGCircleElement;
  private readonly stateCurvePath: SVGPathElement;
  private state: QuantumState;
  private mode: PlotMode;

  constructor(host: HTMLElement, options: OscillatorPlotOptions) {
    assertValidQuantumState(options.state);
    const initialMode = options.mode ?? "eigenstate";
    assertPlotMode(initialMode);
    this.host = host;
    this.state = { ...options.state };
    this.mode = initialMode;
    this.host.dataset.oscillatorPlot = "true";

    this.svg = svgElement("svg", {
      class: "oscillator-plot-svg",
      viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
      preserveAspectRatio: "xMidYMid meet",
      role: "img",
      "aria-labelledby": "oscillator-plot-title oscillator-plot-description",
      "data-plot-svg": "true",
    });

    this.title = svgElement("title", { id: "oscillator-plot-title" });
    this.description = svgElement("desc", { id: "oscillator-plot-description" });
    this.svg.append(this.title, this.description);

    const defs = svgElement("defs");
    const clipPath = svgElement("clipPath", { id: "oscillator-plot-clip" });
    clipPath.append(
      svgElement("rect", {
        x: MARGIN.left,
        y: MARGIN.top,
        width: INNER_WIDTH,
        height: INNER_HEIGHT,
      }),
    );
    const axisArrow = svgElement("marker", {
      id: AXIS_ARROW_ID,
      viewBox: "0 0 10 10",
      refX: 8.5,
      refY: 5,
      markerWidth: AXIS_ARROW_MARKER_SIZE,
      markerHeight: AXIS_ARROW_MARKER_SIZE,
      orient: "auto",
      markerUnits: "strokeWidth",
      "data-axis-arrow": "true",
    });
    axisArrow.append(
      svgElement("path", {
        class: "plot-axis-arrow",
        d: "M 0 0 L 10 5 L 0 10 z",
      }),
    );
    defs.append(clipPath, axisArrow);
    this.svg.append(defs);

    const plotBackground = svgElement("rect", {
      class: "plot-background",
      x: MARGIN.left,
      y: MARGIN.top,
      width: INNER_WIDTH,
      height: INNER_HEIGHT,
      rx: 22,
    });
    this.svg.append(plotBackground);

    const axes = svgElement("g", {
      class: "plot-axes",
      "aria-hidden": "true",
    });
    const xAxisY = yToView(0);
    axes.append(
      svgElement("line", {
        class: "plot-axis",
        x1: MARGIN.left,
        x2: MARGIN.left + INNER_WIDTH,
        y1: fixed(xAxisY),
        y2: fixed(xAxisY),
        "marker-end": `url(#${AXIS_ARROW_ID})`,
        "data-plot-axis": "x",
      }),
      svgElement("line", {
        class: "plot-axis",
        x1: fixed(xToView(0)),
        x2: fixed(xToView(0)),
        y1: MARGIN.top + INNER_HEIGHT,
        y2: MARGIN.top,
        "marker-end": `url(#${AXIS_ARROW_ID})`,
        "data-plot-axis": "y",
      }),
    );
    this.svg.append(axes);

    const clippedLayer = svgElement("g", {
      "clip-path": "url(#oscillator-plot-clip)",
      "data-plot-content": "true",
    });

    const potentialPath = svgElement("path", {
      class: "potential-path",
      d: sampledPath(PLOT_DOMAIN.xMin, PLOT_DOMAIN.xMax, 561, potentialEnergy),
      "data-potential-path": "true",
    });
    clippedLayer.append(potentialPath);

    this.energyLine = svgElement("line", {
      class: "selected-energy-line",
      style: "stroke: var(--state-color)",
      x1: fixed(xToView(ENERGY_LINE_MIN_XI)),
      x2: fixed(xToView(ENERGY_LINE_MAX_XI)),
      "data-energy-line": "true",
    });
    clippedLayer.append(this.energyLine);

    this.energyLabel = svgElement("foreignObject", {
      class: "plot-label-object energy-label",
      x: fixed(xToView(ENERGY_LABEL_XI)),
      width: ENERGY_LABEL_WIDTH,
      height: ENERGY_LABEL_HEIGHT,
      "data-energy-label": "true",
      "aria-hidden": "true",
    });
    const energyLabelMath = htmlElement("div", {
      class: "plot-math-label energy-label-math",
      "data-plot-math-label": "energy",
    });
    energyLabelMath.textContent = "E";
    this.energyLabel.append(energyLabelMath);
    clippedLayer.append(this.energyLabel);

    this.potentialLabel = svgElement("foreignObject", {
      class: "plot-label-object potential-label",
      x: fixed(xToView(POTENTIAL_LABEL_XI)),
      y: fixed(yToView(POTENTIAL_LABEL_Y) - POTENTIAL_LABEL_HEIGHT / 2),
      width: POTENTIAL_LABEL_WIDTH,
      height: POTENTIAL_LABEL_HEIGHT,
      "data-potential-label": "true",
      "aria-hidden": "true",
    });
    const potentialLabelMath = htmlElement("div", {
      class: "plot-math-label potential-label-math",
      "data-plot-math-label": "potential",
    });
    potentialLabelMath.textContent = "V(x)";
    this.potentialLabel.append(potentialLabelMath);
    clippedLayer.append(this.potentialLabel);

    this.stateCurvePath = svgElement("path", {
      class: "state-curve-path",
      style: "stroke: var(--state-color)",
      "data-state-curve-path": "true",
    });
    clippedLayer.append(this.stateCurvePath);

    this.leftTurningMarker = svgElement("circle", {
      class: "turning-marker",
      r: TURNING_MARKER_RADIUS,
      style: "fill: var(--state-color)",
      "data-turning-marker": "left",
    });
    this.rightTurningMarker = svgElement("circle", {
      class: "turning-marker",
      r: TURNING_MARKER_RADIUS,
      style: "fill: var(--state-color)",
      "data-turning-marker": "right",
    });
    clippedLayer.append(this.leftTurningMarker, this.rightTurningMarker);
    this.svg.append(clippedLayer);

    this.host.replaceChildren(this.svg);
    this.setState(this.state);
  }

  setState(state: QuantumState): void {
    assertValidQuantumState(state);
    this.state = { ...state };

    const energy = energyInHbarOmega(state.n);
    const turningPoint = turningPointXi(state.n);
    const probability = forbiddenProbability(state.n);
    const stateColor = eigenstateColor(state.n);
    this.updateStateCurve();

    const energyY = yToView(energy);
    const leftX = xToView(-turningPoint);
    const rightX = xToView(turningPoint);
    this.energyLine.setAttribute("y1", fixed(energyY));
    this.energyLine.setAttribute("y2", fixed(energyY));
    this.energyLabel.setAttribute("y", fixed(energyY - ENERGY_LABEL_HEIGHT / 2));

    for (const [marker, x] of [
      [this.leftTurningMarker, leftX],
      [this.rightTurningMarker, rightX],
    ] as const) {
      marker.setAttribute("cx", fixed(x));
      marker.setAttribute("cy", fixed(energyY));
    }

    const curveName = this.mode === "eigenstate" ? "eigenstate" : "probability density";
    const displayScale =
      this.mode === "eigenstate"
        ? EIGENSTATE_DISPLAY_SCALE
        : PROBABILITY_DENSITY_DISPLAY_SCALE;
    this.description.textContent =
      `State n ${state.n}. A neutral parabolic potential is shown behind the ` +
      `${curveName}, shown with a vertical display magnification of ${displayScale.toFixed(1)} ` +
      `about the fixed y equals zero baseline shared by every state. ` +
      `The fixed-width colored energy segment at ${energy.toFixed(1)} h-bar omega contains the classical ` +
      `turning points, marked at plus and minus ${turningPoint.toFixed(3)} oscillator lengths, and is labeled E. ` +
      `The potential is labeled V of x beside its upper-right branch. ` +
      `The forbidden-region probability ` +
      `is ${(100 * probability).toFixed(2)} percent.`;

    this.host.dataset.stateN = String(state.n);
    this.host.dataset.energy = String(energy);
    this.host.dataset.turningPoint = turningPoint.toFixed(12);
    this.host.dataset.forbiddenProbability = probability.toFixed(12);
    this.host.dataset.stateColor = stateColor;
    this.host.style.setProperty("--state-color", stateColor);
    this.svg.dataset.stateColor = stateColor;
    this.svg.style.setProperty("--state-color", stateColor);
    this.updateModeMetadata();
  }

  private updateStateCurve(): void {
    const stateY =
      this.mode === "eigenstate"
        ? (x: number): number =>
            EIGENSTATE_DISPLAY_SCALE *
            normalizedDimensionlessEigenfunction(this.state.n, x)
        : (x: number): number =>
            PROBABILITY_DENSITY_DISPLAY_SCALE *
            probabilityDensity(this.state.n, x);

    this.stateCurvePath.setAttribute(
      "d",
      sampledPath(PLOT_DOMAIN.xMin, PLOT_DOMAIN.xMax, 673, stateY),
    );
  }

  private updateModeMetadata(): void {
    const isEigenstate = this.mode === "eigenstate";
    const curveName = isEigenstate ? "eigenstate" : "probability density";

    this.host.dataset.plotMode = this.mode;
    this.svg.dataset.plotMode = this.mode;
    this.stateCurvePath.dataset.curveMode = this.mode;
    this.stateCurvePath.classList.toggle("eigenstate-path", isEigenstate);
    this.stateCurvePath.classList.toggle("probability-density-path", !isEigenstate);
    if (isEigenstate) {
      this.stateCurvePath.dataset.eigenstatePath = "true";
      delete this.stateCurvePath.dataset.probabilityDensityPath;
    } else {
      this.stateCurvePath.dataset.probabilityDensityPath = "true";
      delete this.stateCurvePath.dataset.eigenstatePath;
    }

    this.title.textContent = `Harmonic oscillator potential and ${curveName}`;
    this.svg.setAttribute(
      "aria-label",
      `Oscillator ${curveName} n = ${this.state.n}`,
    );
  }

  setMode(mode: PlotMode): void {
    assertPlotMode(mode);
    if (mode === this.mode) {
      return;
    }
    this.mode = mode;
    // Refresh state-derived accessible text and mode metadata without replacing
    // any retained SVG nodes.
    this.setState(this.state);
  }

  getMode(): PlotMode {
    return this.mode;
  }

  getState(): QuantumState {
    return { ...this.state };
  }

  destroy(): void {
    this.host.replaceChildren();
    this.host.style.removeProperty("--state-color");
    delete this.host.dataset.oscillatorPlot;
    delete this.host.dataset.plotMode;
    delete this.host.dataset.stateN;
    delete this.host.dataset.energy;
    delete this.host.dataset.turningPoint;
    delete this.host.dataset.forbiddenProbability;
    delete this.host.dataset.stateColor;
  }
}
