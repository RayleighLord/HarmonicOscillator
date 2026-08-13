import { energyInHbarOmega } from "../math/oscillator";
import { eigenstateColor } from "../state-colors";
import {
  assertQuantumState,
  MAX_QUANTUM_NUMBER,
  MIN_QUANTUM_NUMBER,
} from "../types";
import type { QuantumNumber, QuantumState } from "../types";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const VIEWBOX_WIDTH = 240;
const VIEWBOX_HEIGHT = 400;
const FIRST_ROW_Y = 25;
const LAST_ROW_Y = 375;
const MOBILE_MEDIA_QUERY = "(max-width: 800px)";
const REDUCED_MOTION_MEDIA_QUERY = "(prefers-reduced-motion: reduce)";

export const ENERGY_LADDER_STATES: readonly QuantumNumber[] = Object.freeze([
  15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
]);

export interface EnergyLadderOptions {
  readonly selectedState: QuantumState;
  readonly onSelect: (state: QuantumState) => void;
}

type Cleanup = () => void;

function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NAMESPACE, name);
  for (const [attribute, value] of Object.entries(attributes)) {
    element.setAttribute(attribute, String(value));
  }
  return element;
}

function rowY(index: number): number {
  return (
    FIRST_ROW_Y +
    (index / (ENERGY_LADDER_STATES.length - 1)) *
      (LAST_ROW_Y - FIRST_ROW_Y)
  );
}

function energyText(n: number): string {
  return energyInHbarOmega(n).toFixed(1);
}

/**
 * Retained energy ladder. The SVG supplies the presentation while each rung
 * is a native HTML button with a 44-pixel target and explicit accessible name.
 */
export class EnergyLadder {
  readonly root: HTMLElement;
  readonly stateButtons: ReadonlyMap<number, HTMLButtonElement>;

  private readonly host: HTMLElement;
  private readonly controls: HTMLDivElement;
  private readonly options: EnergyLadderOptions;
  private readonly mutableStateButtons = new Map<number, HTMLButtonElement>();
  private readonly guideLines = new Map<number, SVGLineElement>();
  private readonly cleanup: Cleanup[] = [];
  private selectedState: QuantumState;
  private isMobile = false;
  private destroyed = false;

  constructor(host: HTMLElement, options: EnergyLadderOptions) {
    assertQuantumState(options.selectedState);

    this.host = host;
    this.options = options;
    this.selectedState = { ...options.selectedState };
    this.host.dataset.energyLadder = "";

    this.root = document.createElement("nav");
    this.root.className = "energy-ladder";
    this.root.setAttribute(
      "aria-label",
      `Quantum harmonic oscillator energy eigenstates from n = ${MIN_QUANTUM_NUMBER} through n = ${MAX_QUANTUM_NUMBER}`,
    );
    this.bindResponsiveOrientation();

    const svg = this.createScale();
    const controls = document.createElement("div");
    controls.className = "energy-ladder__controls";
    this.controls = controls;

    ENERGY_LADDER_STATES.forEach((n, index) => {
      const button = this.createStateButton(n, index);
      controls.append(button);
      this.mutableStateButtons.set(n, button);
    });

    this.root.append(svg, controls);
    this.host.append(this.root);
    this.stateButtons = this.mutableStateButtons;

    this.bindEvents();
    this.setSelectedState(this.selectedState);
  }

  setSelectedState(state: QuantumState): void {
    assertQuantumState(state);
    this.selectedState = { ...state };
    this.host.dataset.stateN = String(state.n);
    const stateColor = eigenstateColor(state.n);
    this.host.dataset.stateColor = stateColor;
    this.host.style.setProperty("--state-color", stateColor);
    this.root.dataset.stateColor = stateColor;
    this.root.style.setProperty("--state-color", stateColor);

    for (const n of ENERGY_LADDER_STATES) {
      const selected = n === state.n;
      const button = this.mutableStateButtons.get(n);
      const guide = this.guideLines.get(n);

      if (button) {
        button.classList.toggle("is-active", selected);
        button.toggleAttribute("data-selected", selected);
        button.tabIndex = selected ? 0 : -1;
        if (selected) {
          button.setAttribute("aria-current", "true");
        } else {
          button.removeAttribute("aria-current");
        }
      }

      if (guide) {
        guide.classList.toggle("is-active", selected);
        guide.toggleAttribute("data-selected", selected);
      }
    }
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    for (const dispose of this.cleanup.splice(0)) {
      dispose();
    }
    this.root.remove();
    this.root.removeAttribute("data-state-color");
    this.root.style.removeProperty("--state-color");
    this.mutableStateButtons.clear();
    this.guideLines.clear();
    this.host.removeAttribute("data-energy-ladder");
    this.host.removeAttribute("data-state-n");
    this.host.removeAttribute("data-state-color");
    this.host.style.removeProperty("--state-color");
  }

  private createScale(): SVGSVGElement {
    const svg = svgElement("svg", {
      class: "energy-ladder__scale",
      viewBox: `0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`,
      preserveAspectRatio: "none",
      "aria-hidden": "true",
      focusable: "false",
      "data-energy-scale": "",
    });

    const axis = svgElement("line", {
      class: "energy-ladder__axis",
      x1: 100,
      y1: FIRST_ROW_Y,
      x2: 100,
      y2: LAST_ROW_Y,
    });
    svg.append(axis);

    const guides = svgElement("g", { class: "energy-ladder__guides" });
    ENERGY_LADDER_STATES.forEach((n, index) => {
      const y = rowY(index);
      const guide = svgElement("line", {
        class: "energy-ladder__guide",
        x1: 112,
        y1: y,
        x2: 160,
        y2: y,
        "data-energy-guide": "",
        "data-n": n,
        "data-energy": energyText(n),
      });
      guides.append(guide);
      this.guideLines.set(n, guide);
    });
    svg.append(guides);

    return svg;
  }

  private createStateButton(
    n: QuantumNumber,
    index: number,
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "energy-ladder__state";
    button.dataset.energyState = "";
    button.dataset.n = String(n);
    button.dataset.energy = energyText(n);
    button.setAttribute(
      "aria-label",
      `Select state n = ${n}; energy ${energyText(n)} h-bar omega`,
    );
    button.style.position = "absolute";
    button.style.left = "56.6667%";
    button.style.top = `${(rowY(index) / VIEWBOX_HEIGHT) * 100}%`;
    button.style.width = "64px";
    button.style.height = "44px";
    button.style.transform = "translate(-50%, -50%)";

    const label = document.createElement("span");
    label.className = "energy-ladder__state-label";
    label.dataset.energyStateLabel = "";
    label.dataset.n = String(n);
    label.textContent = `n = ${n}`;
    label.setAttribute("aria-hidden", "true");
    button.append(label);

    return button;
  }

  private bindEvents(): void {
    ENERGY_LADDER_STATES.forEach((n, index) => {
      const button = this.mutableStateButtons.get(n);
      if (!button) {
        return;
      }

      this.listen(button, "click", () => {
        this.commitSelection(n, button);
      });
      this.listen(button, "keydown", (event) => {
        this.handleKeydown(event as KeyboardEvent, index);
      });
    });
  }

  private handleKeydown(event: KeyboardEvent, currentIndex: number): void {
    let nextIndex: number | null = null;
    const currentN = ENERGY_LADDER_STATES[currentIndex];

    switch (event.key) {
      case "ArrowUp":
        nextIndex = Math.max(0, currentIndex - 1);
        break;
      case "ArrowDown":
        nextIndex = Math.min(
          ENERGY_LADDER_STATES.length - 1,
          currentIndex + 1,
        );
        break;
      case "ArrowLeft":
        if (currentN !== undefined) {
          nextIndex = ENERGY_LADDER_STATES.indexOf(
            Math.max(MIN_QUANTUM_NUMBER, currentN - 1) as QuantumNumber,
          );
        }
        break;
      case "ArrowRight":
        if (currentN !== undefined) {
          nextIndex = ENERGY_LADDER_STATES.indexOf(
            Math.min(MAX_QUANTUM_NUMBER, currentN + 1) as QuantumNumber,
          );
        }
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = ENERGY_LADDER_STATES.length - 1;
        break;
      default:
        return;
    }

    if (nextIndex === null || nextIndex < 0) {
      return;
    }

    event.preventDefault();
    const n = ENERGY_LADDER_STATES[nextIndex];
    const button = n === undefined ? undefined : this.mutableStateButtons.get(n);
    if (n === undefined || !button) {
      return;
    }

    this.commitSelection(n, button);
  }

  private commitSelection(n: QuantumNumber, button: HTMLButtonElement): void {
    const changed = this.selectedState.n !== n;
    this.setSelectedState({ n });
    if (this.isMobile) {
      button.focus({ preventScroll: true });
      this.centerMobileSelection(button);
    } else {
      button.focus();
    }
    if (changed) {
      this.options.onSelect({ n });
    }
  }

  private bindResponsiveOrientation(): void {
    if (typeof window.matchMedia !== "function") {
      this.setMobileLayout(false);
      return;
    }

    const mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY);
    this.setMobileLayout(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      this.setMobileLayout(event.matches);
    };

    if (
      typeof mediaQuery.addEventListener === "function" &&
      typeof mediaQuery.removeEventListener === "function"
    ) {
      mediaQuery.addEventListener("change", handleChange);
      this.cleanup.push(() => {
        mediaQuery.removeEventListener("change", handleChange);
      });
      return;
    }

    if (
      typeof mediaQuery.addListener === "function" &&
      typeof mediaQuery.removeListener === "function"
    ) {
      mediaQuery.addListener(handleChange);
      this.cleanup.push(() => {
        mediaQuery.removeListener(handleChange);
      });
    }
  }

  private setMobileLayout(isMobile: boolean): void {
    this.isMobile = isMobile;
    this.root.setAttribute(
      "aria-orientation",
      isMobile ? "horizontal" : "vertical",
    );
  }

  private centerMobileSelection(button: HTMLButtonElement): void {
    const centeredLeft =
      button.offsetLeft - (this.controls.clientWidth - button.offsetWidth) / 2;
    const maximumLeft = Math.max(
      0,
      this.controls.scrollWidth - this.controls.clientWidth,
    );
    const left = Math.min(maximumLeft, Math.max(0, centeredLeft));
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia(REDUCED_MOTION_MEDIA_QUERY).matches;

    if (typeof this.controls.scrollTo === "function") {
      this.controls.scrollTo({
        behavior: reducedMotion ? "auto" : "smooth",
        left,
        top: this.controls.scrollTop,
      });
      return;
    }

    this.controls.scrollLeft = left;
  }

  private listen(
    target: EventTarget,
    type: string,
    listener: EventListener,
  ): void {
    target.addEventListener(type, listener);
    this.cleanup.push(() => {
      target.removeEventListener(type, listener);
    });
  }
}
