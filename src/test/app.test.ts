import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { startApp, SYMBOLIC_FORMULAS } from "../app";
import { forbiddenProbability, turningPointXi } from "../math/oscillator";
import { eigenstateColor } from "../state-colors";
import { MAX_QUANTUM_NUMBER } from "../types";

const FORMULA_IDS = Object.freeze({
  "energy-math": SYMBOLIC_FORMULAS.energy,
  "state-formula-math": SYMBOLIC_FORMULAS.eigenstate,
  "length-math": SYMBOLIC_FORMULAS.oscillatorLength,
});

const MODE_FORMULAS = Object.freeze({
  eigenstate: SYMBOLIC_FORMULAS.eigenstate,
  probabilityDensity: SYMBOLIC_FORMULAS.probabilityDensity,
});

function fixture(): void {
  document.body.innerHTML = `
    <div id="app-shell" data-ui-hidden="false">
      <div id="energy-math"></div>
      <span id="state-formula-label">Eigenstate</span>
      <div id="state-formula-math"></div>
      <div id="plot-mode-control" role="group" aria-label="Quantity to plot">
        <button type="button" data-plot-mode-control="eigenstate" aria-pressed="true">
          <span data-plot-mode-math="eigenstate"></span>
        </button>
        <button type="button" data-plot-mode-control="probabilityDensity" aria-pressed="false">
          <span data-plot-mode-math="probabilityDensity"></span>
        </button>
      </div>
      <div id="length-math"></div>
      <div id="oscillator-stage" aria-describedby="plot-description"></div>
      <p id="plot-description"></p>
      <div id="energy-ladder"></div>
      <output id="probability-value">—</output>
      <p id="interaction-status" role="status" aria-live="polite"></p>
      <button
        id="ui-visibility-toggle"
        type="button"
        aria-expanded="true"
        aria-label="Hide interface"
      >
        <span id="clean-view-label">Hide UI</span>
      </button>
    </div>
  `;
}

function getById<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Expected fixture element #${id}.`);
  }
  return element as T;
}

function queryRequired<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Expected element matching ${selector}.`);
  }
  return element;
}

function renderedFormulaAnnotations(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(FORMULA_IDS).map(([id]) => {
      const annotation = getById(id).querySelector(
        'annotation[encoding="application/x-tex"]',
      );
      if (!annotation) {
        throw new Error(`Expected a KaTeX annotation in #${id}.`);
      }
      return [id, annotation.textContent ?? ""];
    }),
  );
}

function renderedLadderAnnotations(): string[] {
  return [...document.querySelectorAll<HTMLElement>("[data-energy-state]")].map(
    (button) => {
      const annotation = button.querySelector(
        'annotation[encoding="application/x-tex"]',
      );
      if (!annotation) {
        throw new Error(`Expected a KaTeX annotation for state ${button.dataset.n}.`);
      }
      return annotation.textContent ?? "";
    },
  );
}

function renderedModeAnnotation(mode: "eigenstate" | "probabilityDensity"): string {
  const annotation = queryRequired<HTMLElement>(
    `[data-plot-mode-math="${mode}"]`,
  ).querySelector('annotation[encoding="application/x-tex"]');
  if (!annotation) {
    throw new Error(`Expected a KaTeX annotation for plot mode ${mode}.`);
  }
  return annotation.textContent ?? "";
}

function renderedPlotLabelAnnotation(label: "energy" | "potential"): string {
  const annotation = document.querySelector(
    `[data-plot-math-label="${label}"] annotation[encoding="application/x-tex"]`,
  );
  if (!annotation) {
    throw new Error(`Expected a KaTeX annotation for the ${label} plot label.`);
  }
  return annotation.textContent ?? "";
}

describe("harmonic-oscillator application", () => {
  beforeEach(() => {
    fixture();
    startApp();
  });

  afterEach(() => {
    window.dispatchEvent(new Event("pagehide"));
    document.body.replaceChildren();
    delete document.documentElement.dataset.uiHidden;
  });

  it("renders generic symbolic formulas and the ground-state presentation", () => {
    expect(renderedFormulaAnnotations()).toEqual(FORMULA_IDS);

    const energyAnnotation = FORMULA_IDS["energy-math"];
    const eigenstateAnnotation = FORMULA_IDS["state-formula-math"];
    const lengthAnnotation = FORMULA_IDS["length-math"];
    expect(energyAnnotation).toContain("E_n");
    expect(energyAnnotation).toContain("n+");
    expect(eigenstateAnnotation).toContain("\\psi_n(x)");
    expect(eigenstateAnnotation).toContain(
      "\\frac{1}{\\pi^{1/4}\\sqrt{2^n n!\\,d}}",
    );
    expect(eigenstateAnnotation).toContain("H_n\\!\\left(\\frac{x}{d}\\right)");
    expect(eigenstateAnnotation).toContain(
      "\\exp\\!\\left(-\\frac{x^2}{2d^2}\\right)",
    );
    expect(eigenstateAnnotation).not.toContain("\\psi_0");
    expect(eigenstateAnnotation).not.toContain("\\ell");
    expect(lengthAnnotation).toContain("d=\\sqrt");
    expect(lengthAnnotation).not.toContain("\\ell");
    expect(renderedModeAnnotation("eigenstate")).toBe("\\psi_n");
    expect(renderedModeAnnotation("probabilityDensity")).toBe(
      "\\left|\\psi_n\\right|^2",
    );
    expect(getById("state-formula-label").textContent).toBe("Eigenstate");

    const eigenstateMode = queryRequired<HTMLButtonElement>(
      '[data-plot-mode-control="eigenstate"]',
    );
    const densityMode = queryRequired<HTMLButtonElement>(
      '[data-plot-mode-control="probabilityDensity"]',
    );
    expect(eigenstateMode.getAttribute("aria-pressed")).toBe("true");
    expect(densityMode.getAttribute("aria-pressed")).toBe("false");
    expect(getById("oscillator-stage").dataset.plotMode).toBe("eigenstate");
    expect(getById("app-shell").dataset.plotMode).toBe("eigenstate");
    expect(getById("oscillator-stage").getAttribute("aria-label")).toContain(
      "selected eigenstate",
    );

    const groundState = queryRequired<HTMLButtonElement>(
      'button[data-energy-state][data-n="0"]',
    );
    expect(document.querySelectorAll("button[data-energy-state]")).toHaveLength(
      MAX_QUANTUM_NUMBER + 1,
    );
    expect(renderedLadderAnnotations()).toEqual(
      Array.from(
        { length: MAX_QUANTUM_NUMBER + 1 },
        (_, index) => `n=${MAX_QUANTUM_NUMBER - index}`,
      ),
    );
    expect(renderedPlotLabelAnnotation("energy")).toBe("E");
    expect(renderedPlotLabelAnnotation("potential")).toBe("V(x)");
    expect(groundState.getAttribute("aria-current")).toBe("true");
    expect(groundState.tabIndex).toBe(0);
    expect(getById("oscillator-stage").dataset.stateN).toBe("0");
    expect(getById("app-shell").dataset.stateColor).toBe(eigenstateColor(0));
    const probability = getById<HTMLOutputElement>("probability-value");
    expect(probability.value).toBe("15.73%");
    expect(probability.dataset.probability).toBe(
      forbiddenProbability(0).toFixed(12),
    );
    expect(probability.getAttribute("aria-label")).toContain(
      "for state n equals 0",
    );
    expect(getById("interaction-status").textContent).toContain(
      "Eigenstate for state n = 0 selected.",
    );
  });

  it("updates the retained plot, probability, status, and active rung without rewriting the selected formula", () => {
    const annotationsBefore = renderedFormulaAnnotations();
    const stage = getById("oscillator-stage");
    const retainedPlot = queryRequired<SVGSVGElement>("svg[data-plot-svg]");
    const retainedEnergyLabel = queryRequired<SVGForeignObjectElement>(
      "[data-energy-label]",
    );
    const retainedPotentialLabel = queryRequired<SVGForeignObjectElement>(
      "[data-potential-label]",
    );
    const plotAnnotationsBefore = {
      energy: renderedPlotLabelAnnotation("energy"),
      potential: renderedPlotLabelAnnotation("potential"),
    };
    const initialEigenstate = queryRequired<SVGPathElement>(
      "[data-state-curve-path]",
    ).getAttribute("d");
    const groundState = queryRequired<HTMLButtonElement>(
      'button[data-energy-state][data-n="0"]',
    );
    const highestState = queryRequired<HTMLButtonElement>(
      'button[data-energy-state][data-n="15"]',
    );

    highestState.click();

    expect(stage.querySelector("svg[data-plot-svg]")).toBe(retainedPlot);
    expect(stage.querySelector("[data-energy-label]")).toBe(retainedEnergyLabel);
    expect(stage.querySelector("[data-potential-label]")).toBe(retainedPotentialLabel);
    expect(stage.dataset.stateN).toBe("15");
    expect(getById("app-shell").dataset.stateColor).toBe(eigenstateColor(15));
    expect(getById("app-shell").style.getPropertyValue("--state-color")).toBe(
      eigenstateColor(15),
    );
    expect(Number(stage.dataset.turningPoint)).toBeCloseTo(turningPointXi(15), 11);
    expect(Number(stage.dataset.forbiddenProbability)).toBeCloseTo(
      forbiddenProbability(15),
      11,
    );
    expect(
      queryRequired<SVGPathElement>("[data-state-curve-path]").getAttribute(
        "d",
      ),
    ).not.toBe(initialEigenstate);
    expect(retainedPlot.getAttribute("aria-label")).toContain("n = 15");

    expect(highestState.getAttribute("aria-current")).toBe("true");
    expect(highestState.tabIndex).toBe(0);
    expect(document.activeElement).toBe(highestState);
    expect(groundState.hasAttribute("aria-current")).toBe(false);
    expect(groundState.tabIndex).toBe(-1);

    const probability = getById<HTMLOutputElement>("probability-value");
    expect(probability.value).toBe("5.30%");
    expect(probability.getAttribute("aria-label")).toContain(
      "for state n equals 15",
    );
    expect(getById("interaction-status").textContent).toContain(
      "Turning points are at plus and minus 5.57 oscillator lengths.",
    );
    expect(getById("interaction-status").textContent).toContain(
      "Forbidden-region probability 5.30 percent.",
    );

    expect(renderedFormulaAnnotations()).toEqual(annotationsBefore);
    expect(renderedFormulaAnnotations()).toEqual(FORMULA_IDS);
    expect({
      energy: renderedPlotLabelAnnotation("energy"),
      potential: renderedPlotLabelAnnotation("potential"),
    }).toEqual(plotAnnotationsBefore);
  });

  it("switches formula and retained curve between eigenstate and density without changing n", () => {
    const stage = getById("oscillator-stage");
    const retainedPlot = queryRequired<SVGSVGElement>("svg[data-plot-svg]");
    const retainedCurve = queryRequired<SVGPathElement>("[data-state-curve-path]");
    const highestState = queryRequired<HTMLButtonElement>(
      'button[data-energy-state][data-n="15"]',
    );
    const eigenstateMode = queryRequired<HTMLButtonElement>(
      '[data-plot-mode-control="eigenstate"]',
    );
    const densityMode = queryRequired<HTMLButtonElement>(
      '[data-plot-mode-control="probabilityDensity"]',
    );

    highestState.click();
    const eigenstateGeometry = retainedCurve.getAttribute("d");
    densityMode.click();

    expect(stage.querySelector("svg[data-plot-svg]")).toBe(retainedPlot);
    expect(stage.querySelector("[data-state-curve-path]")).toBe(retainedCurve);
    expect(stage.dataset.stateN).toBe("15");
    expect(highestState.getAttribute("aria-current")).toBe("true");
    expect(stage.dataset.plotMode).toBe("probabilityDensity");
    expect(getById("app-shell").dataset.plotMode).toBe("probabilityDensity");
    expect(retainedPlot.dataset.plotMode).toBe("probabilityDensity");
    expect(retainedCurve.dataset.curveMode).toBe("probabilityDensity");
    expect(retainedCurve.hasAttribute("data-probability-density-path")).toBe(true);
    expect(retainedCurve.hasAttribute("data-eigenstate-path")).toBe(false);
    expect(retainedCurve.getAttribute("d")).not.toBe(eigenstateGeometry);
    expect(densityMode.getAttribute("aria-pressed")).toBe("true");
    expect(densityMode.classList.contains("is-active")).toBe(true);
    expect(eigenstateMode.getAttribute("aria-pressed")).toBe("false");
    expect(getById("state-formula-label").textContent).toBe("Probability density");
    expect(renderedFormulaAnnotations()["state-formula-math"]).toBe(
      MODE_FORMULAS.probabilityDensity,
    );
    const densityFormula = MODE_FORMULAS.probabilityDensity;
    expect(densityFormula).toContain("\\left|\\psi_n(x)\\right|^2");
    expect(densityFormula).toContain("H_n^2");
    expect(densityFormula).toContain("\\exp\\!\\left(-\\frac{x^2}{d^2}\\right)");
    expect(densityFormula).not.toContain("\\psi_{15}");
    expect(stage.getAttribute("aria-label")).toContain("selected probability density");
    expect(getById("plot-description").textContent).toContain(
      "nonnegative probability density",
    );
    expect(getById("interaction-status").textContent).toContain(
      "Probability density for state n = 15 selected.",
    );

    eigenstateMode.click();

    expect(stage.dataset.stateN).toBe("15");
    expect(stage.dataset.plotMode).toBe("eigenstate");
    expect(retainedCurve.dataset.curveMode).toBe("eigenstate");
    expect(retainedCurve.hasAttribute("data-eigenstate-path")).toBe(true);
    expect(retainedCurve.hasAttribute("data-probability-density-path")).toBe(false);
    expect(retainedCurve.getAttribute("d")).toBe(eigenstateGeometry);
    expect(renderedFormulaAnnotations()["state-formula-math"]).toBe(
      MODE_FORMULAS.eigenstate,
    );
  });

  it("removes plot-mode listeners during cleanup", () => {
    const densityMode = queryRequired<HTMLButtonElement>(
      '[data-plot-mode-control="probabilityDensity"]',
    );
    window.dispatchEvent(new Event("pagehide"));

    densityMode.click();

    expect(densityMode.getAttribute("aria-pressed")).toBe("false");
    expect(getById("state-formula-label").textContent).toBe("Eigenstate");
  });

  it("keeps clean-view state and accessible toggle semantics synchronized", () => {
    const shell = getById("app-shell");
    const toggle = getById<HTMLButtonElement>("ui-visibility-toggle");
    const label = getById("clean-view-label");

    expect(shell.dataset.uiHidden).toBe("false");
    expect(document.documentElement.dataset.uiHidden).toBe("false");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("Hide interface");
    expect(label.textContent).toBe("Hide UI");

    toggle.click();

    expect(shell.dataset.uiHidden).toBe("true");
    expect(document.documentElement.dataset.uiHidden).toBe("true");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("Show interface");
    expect(toggle.title).toBe("Show interface (H)");
    expect(label.textContent).toBe("Show UI");

    const shortcut = new KeyboardEvent("keydown", {
      key: "H",
      bubbles: true,
      cancelable: true,
    });
    expect(document.dispatchEvent(shortcut)).toBe(false);

    expect(shell.dataset.uiHidden).toBe("false");
    expect(document.documentElement.dataset.uiHidden).toBe("false");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("Hide interface");
    expect(toggle.title).toBe("Hide interface (H)");
    expect(label.textContent).toBe("Hide UI");
    expect(document.activeElement).toBe(toggle);
  });
});
