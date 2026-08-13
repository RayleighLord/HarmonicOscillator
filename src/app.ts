import katex from "katex";

import { EnergyLadder } from "./ladder";
import { forbiddenProbability, turningPointXi } from "./math/oscillator";
import { OscillatorPlot } from "./plot";
import { eigenstateColor } from "./state-colors";
import type { AppState, PlotMode } from "./types";
import { AppController } from "./ui/controller";

const ENERGY_TEX = String.raw`E_n=\hbar\omega\left(n+\frac{1}{2}\right)`;
const EIGENSTATE_TEX = String.raw`\psi_n(x)=\frac{1}{\pi^{1/4}\sqrt{2^n n!\,d}}\,H_n\!\left(\frac{x}{d}\right)\exp\!\left(-\frac{x^2}{2d^2}\right)`;
const PROBABILITY_DENSITY_TEX = String.raw`\left|\psi_n(x)\right|^2=\frac{1}{\sqrt{\pi}\,2^n n!\,d}\,H_n^2\!\left(\frac{x}{d}\right)\exp\!\left(-\frac{x^2}{d^2}\right)`;
const LENGTH_TEX = String.raw`d=\sqrt{\frac{\hbar}{m\omega}}`;
const MODE_TEX: Readonly<Record<PlotMode, string>> = Object.freeze({
  eigenstate: String.raw`\psi_n`,
  probabilityDensity: String.raw`\left|\psi_n\right|^2`,
});
const STATE_FORMULAS: Readonly<
  Record<PlotMode, { readonly label: string; readonly tex: string; readonly stageLabel: string; readonly description: string }>
> = Object.freeze({
  eigenstate: Object.freeze({
    label: "Eigenstate",
    tex: EIGENSTATE_TEX,
    stageLabel: "Harmonic oscillator potential and selected eigenstate",
    description:
      "The pale parabola is the harmonic oscillator potential. The signed eigenstate is plotted from the common zero axis. The fixed-width energy line is labeled E, and the potential is labeled V of x beside its upper-right branch.",
  }),
  probabilityDensity: Object.freeze({
    label: "Probability density",
    tex: PROBABILITY_DENSITY_TEX,
    stageLabel: "Harmonic oscillator potential and selected probability density",
    description:
      "The pale parabola is the harmonic oscillator potential. The nonnegative probability density is vertically magnified by 20 from the common zero axis. The fixed-width energy line is labeled E, and the potential is labeled V of x beside its upper-right branch.",
  }),
});
const PLOT_LABEL_TEX = Object.freeze({
  energy: String.raw`E`,
  potential: String.raw`V(x)`,
});

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Required element #${id} is missing.`);
  }
  return element as T;
}

function renderMath(element: HTMLElement, tex: string, displayMode = false): void {
  katex.render(tex, element, {
    displayMode,
    output: "htmlAndMathml",
    throwOnError: false,
    strict: "warn",
  });
}

function editableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

export function startApp(): void {
  renderMath(getElement("energy-math"), ENERGY_TEX);
  renderMath(getElement("length-math"), LENGTH_TEX);
  for (const modeLabel of document.querySelectorAll<HTMLElement>("[data-plot-mode-math]")) {
    const mode = modeLabel.dataset.plotModeMath;
    if (mode === "eigenstate" || mode === "probabilityDensity") {
      renderMath(modeLabel, MODE_TEX[mode]);
    }
  }

  const appShell = getElement<HTMLElement>("app-shell");
  const stage = getElement<HTMLElement>("oscillator-stage");
  const plotDescription = getElement<HTMLElement>("plot-description");
  const stateFormulaLabel = getElement<HTMLElement>("state-formula-label");
  const stateFormulaMath = getElement<HTMLElement>("state-formula-math");
  const ladderHost = getElement<HTMLElement>("energy-ladder");
  const probabilityValue = getElement<HTMLOutputElement>("probability-value");
  const status = getElement<HTMLElement>("interaction-status");
  const uiToggle = getElement<HTMLButtonElement>("ui-visibility-toggle");
  const uiToggleLabel = getElement<HTMLElement>("clean-view-label");
  const modeControls = [...document.querySelectorAll<HTMLButtonElement>("[data-plot-mode-control]")];

  const controller = new AppController();
  const initialAppState = controller.getState();
  const initialState = initialAppState.selectedState;
  const plot = new OscillatorPlot(stage, { state: initialState });
  for (const label of stage.querySelectorAll<HTMLElement>("[data-plot-math-label]")) {
    const key = label.dataset.plotMathLabel;
    if (key === "energy" || key === "potential") {
      renderMath(label, PLOT_LABEL_TEX[key]);
    }
  }
  const ladder = new EnergyLadder(ladderHost, {
    selectedState: initialState,
    onSelect: (state) => controller.selectState(state),
  });
  for (const [n, button] of ladder.stateButtons) {
    const label = button.querySelector<HTMLElement>(".energy-ladder__state-label");
    if (label) {
      renderMath(label, `n=${n}`);
    }
  }

  let renderedPlotMode: PlotMode | undefined;

  function renderState(state: Readonly<AppState>): void {
    appShell.dataset.uiHidden = String(state.uiHidden);
    appShell.dataset.plotMode = state.plotMode;
    document.documentElement.dataset.uiHidden = String(state.uiHidden);
    ladder.setSelectedState(state.selectedState);
    if (plot.getMode() !== state.plotMode) {
      plot.setMode(state.plotMode);
    }
    if (plot.getState().n !== state.selectedState.n) {
      plot.setState(state.selectedState);
    }

    if (renderedPlotMode !== state.plotMode) {
      const formula = STATE_FORMULAS[state.plotMode];
      renderMath(stateFormulaMath, formula.tex);
      stateFormulaLabel.textContent = formula.label;
      stage.setAttribute("aria-label", formula.stageLabel);
      plotDescription.textContent = formula.description;
      renderedPlotMode = state.plotMode;
    }
    for (const button of modeControls) {
      const selected = button.dataset.plotModeControl === state.plotMode;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }

    const n = state.selectedState.n;
    const color = eigenstateColor(n);
    appShell.dataset.stateN = String(n);
    appShell.dataset.stateColor = color;
    appShell.style.setProperty("--state-color", color);
    const probability = forbiddenProbability(n);
    const turningPoint = turningPointXi(n);
    probabilityValue.value = `${(probability * 100).toFixed(2)}%`;
    probabilityValue.textContent = `${(probability * 100).toFixed(2)}%`;
    probabilityValue.dataset.probability = probability.toFixed(12);
    probabilityValue.setAttribute(
      "aria-label",
      `${(probability * 100).toFixed(2)} percent probability in the classically forbidden region for state n equals ${n}`,
    );

    uiToggle.setAttribute("aria-expanded", String(!state.uiHidden));
    uiToggle.setAttribute("aria-pressed", String(state.uiHidden));
    uiToggle.setAttribute("aria-label", state.uiHidden ? "Show interface" : "Hide interface");
    uiToggle.title = state.uiHidden ? "Show interface (H)" : "Hide interface (H)";
    uiToggleLabel.textContent = state.uiHidden ? "Show UI" : "Hide UI";
    const quantity = state.plotMode === "eigenstate" ? "Eigenstate" : "Probability density";
    status.textContent =
      `${quantity} for state n = ${n} selected. Turning points are at plus and minus ${turningPoint.toFixed(2)} ` +
      `oscillator lengths. Forbidden-region probability ${(probability * 100).toFixed(2)} percent.`;
  }

  const unsubscribe = controller.subscribe(renderState);

  const toggleUi = (): void => {
    controller.toggleUiHidden();
  };
  uiToggle.addEventListener("click", toggleUi);

  const selectPlotMode = (event: Event): void => {
    const button = event.currentTarget;
    if (!(button instanceof HTMLButtonElement)) {
      return;
    }
    const mode = button.dataset.plotModeControl;
    if (mode === "eigenstate" || mode === "probabilityDensity") {
      controller.setPlotMode(mode);
    }
  };
  for (const button of modeControls) {
    button.addEventListener("click", selectPlotMode);
  }

  const handleShortcut = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || editableTarget(event.target)) {
      return;
    }
    if (event.key.toLowerCase() === "h") {
      event.preventDefault();
      toggleUi();
      uiToggle.focus({ preventScroll: true });
    }
  };
  document.addEventListener("keydown", handleShortcut);

  const cleanup = (): void => {
    unsubscribe();
    document.removeEventListener("keydown", handleShortcut);
    uiToggle.removeEventListener("click", toggleUi);
    for (const button of modeControls) {
      button.removeEventListener("click", selectPlotMode);
    }
    ladder.destroy();
    plot.destroy();
  };
  window.addEventListener("pagehide", cleanup, { once: true });
}

export const SYMBOLIC_FORMULAS = Object.freeze({
  energy: ENERGY_TEX,
  eigenstate: EIGENSTATE_TEX,
  probabilityDensity: PROBABILITY_DENSITY_TEX,
  oscillatorLength: LENGTH_TEX,
});
