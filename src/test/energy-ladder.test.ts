import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ENERGY_LADDER_STATES,
  EnergyLadder,
} from "../ladder/energy-ladder";
import { eigenstateColor } from "../state-colors";
import type { QuantumState } from "../types";

function keydown(target: EventTarget, key: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}

describe("EnergyLadder", () => {
  let host: HTMLDivElement;
  let ladder: EnergyLadder | null;

  beforeEach(() => {
    document.body.replaceChildren();
    host = document.createElement("div");
    document.body.append(host);
    ladder = null;
  });

  afterEach(() => {
    ladder?.destroy();
    document.body.replaceChildren();
  });

  function createLadder(
    selectedState: QuantumState = { n: 0 },
    onSelect = vi.fn<(state: QuantumState) => void>(),
  ): { instance: EnergyLadder; onSelect: typeof onSelect } {
    const instance = new EnergyLadder(host, { selectedState, onSelect });
    ladder = instance;
    return { instance, onSelect };
  }

  it("densifies sixteen native 64-by-44-pixel controls within the compact SVG scale", () => {
    const { instance } = createLadder();
    const svg = host.querySelector<SVGSVGElement>("svg[data-energy-scale]");
    const axis = svg?.querySelector<SVGLineElement>(".energy-ladder__axis");
    const guides = [
      ...(svg?.querySelectorAll<SVGLineElement>("[data-energy-guide]") ?? []),
    ];
    const buttons = [
      ...host.querySelectorAll<HTMLButtonElement>("button[data-energy-state]"),
    ];

    expect(instance.root.tagName).toBe("NAV");
    expect(instance.root.getAttribute("aria-label")).toContain(
      "energy eigenstates from n = 0 through n = 15",
    );
    expect(svg?.getAttribute("viewBox")).toBe("0 0 240 400");
    expect(svg?.querySelectorAll(".energy-ladder__axis")).toHaveLength(1);
    expect(axis?.getAttribute("x1")).toBe("100");
    expect(axis?.getAttribute("x2")).toBe("100");
    expect(guides).toHaveLength(16);
    const guidePositions = guides.map((guide) =>
      Number(guide.getAttribute("y1")),
    );
    expect(guidePositions[0]).toBe(25);
    expect(guidePositions.at(-1)).toBe(375);
    for (let index = 1; index < guidePositions.length; index += 1) {
      expect(guidePositions[index]! - guidePositions[index - 1]!).toBeCloseTo(
        350 / 15,
        10,
      );
    }
    expect(
      guides.every(
        (guide) =>
          guide.getAttribute("x1") === "112" &&
          guide.getAttribute("x2") === "160",
      ),
    ).toBe(true);
    expect(buttons).toHaveLength(16);
    expect(buttons.map((button) => Number(button.dataset.n))).toEqual(
      ENERGY_LADDER_STATES,
    );
    expect(buttons.map((button) => button.textContent)).toEqual(
      ENERGY_LADDER_STATES.map((n) => `n = ${n}`),
    );
    expect(buttons.every((button) => button.type === "button")).toBe(true);
    expect(buttons.every((button) => button.style.left === "56.6667%")).toBe(
      true,
    );
    expect(buttons.every((button) => button.style.width === "64px")).toBe(
      true,
    );
    expect(buttons.every((button) => button.style.height === "44px")).toBe(
      true,
    );
    expect(instance.stateButtons.size).toBe(16);
    expect(
      buttons.map((button) =>
        button.querySelector<HTMLElement>("[data-energy-state-label]")
          ?.dataset.n,
      ),
    ).toEqual(ENERGY_LADDER_STATES.map(String));
  });

  it("marks the active state with text-independent accessible semantics", () => {
    const { instance } = createLadder({ n: 3 });
    const selected = instance.stateButtons.get(3);
    const unselected = instance.stateButtons.get(4);
    const guide = host.querySelector('[data-energy-guide][data-n="3"]');

    expect(host.dataset.stateN).toBe("3");
    expect(selected?.getAttribute("aria-current")).toBe("true");
    expect(selected?.getAttribute("aria-label")).toContain("energy 3.5");
    expect(selected?.classList.contains("is-active")).toBe(true);
    expect(selected?.tabIndex).toBe(0);
    expect(guide?.classList.contains("is-active")).toBe(true);
    expect(unselected?.hasAttribute("aria-current")).toBe(false);
    expect(unselected?.tabIndex).toBe(-1);
  });

  it("publishes the unique selected-state color and updates it in place", () => {
    const { instance } = createLadder({ n: 0 });
    const root = instance.root;
    const colors = ENERGY_LADDER_STATES.map((n) => eigenstateColor(n));

    expect(new Set(colors).size).toBe(ENERGY_LADDER_STATES.length);
    expect(host.dataset.stateColor).toBe(eigenstateColor(0));
    expect(host.style.getPropertyValue("--state-color")).toBe(
      eigenstateColor(0),
    );
    expect(root.dataset.stateColor).toBe(eigenstateColor(0));
    expect(root.style.getPropertyValue("--state-color")).toBe(
      eigenstateColor(0),
    );

    instance.setSelectedState({ n: 5 });

    expect(instance.root).toBe(root);
    expect(host.dataset.stateColor).toBe(eigenstateColor(5));
    expect(host.style.getPropertyValue("--state-color")).toBe(
      eigenstateColor(5),
    );
    expect(root.dataset.stateColor).toBe(eigenstateColor(5));
    expect(root.style.getPropertyValue("--state-color")).toBe(
      eigenstateColor(5),
    );
  });

  it("commits clicks and updates the existing retained ladder", () => {
    const { instance, onSelect } = createLadder({ n: 0 });
    const svg = host.querySelector("svg[data-energy-scale]");
    const stateSix = instance.stateButtons.get(6) as HTMLButtonElement;

    stateSix.click();

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith({ n: 6 });
    expect(stateSix.getAttribute("aria-current")).toBe("true");
    expect(document.activeElement).toBe(stateSix);
    expect(host.querySelector("svg[data-energy-scale]")).toBe(svg);

    stateSix.click();
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("supports physical arrow navigation plus Home and End", () => {
    const { instance, onSelect } = createLadder({ n: 3 });
    const stateThree = instance.stateButtons.get(3) as HTMLButtonElement;
    stateThree.focus();

    keydown(stateThree, "ArrowUp");
    const stateFour = instance.stateButtons.get(4) as HTMLButtonElement;
    expect(onSelect).toHaveBeenLastCalledWith({ n: 4 });
    expect(document.activeElement).toBe(stateFour);
    expect(stateFour.getAttribute("aria-current")).toBe("true");

    keydown(stateFour, "ArrowDown");
    expect(onSelect).toHaveBeenLastCalledWith({ n: 3 });
    expect(document.activeElement).toBe(stateThree);

    keydown(stateThree, "Home");
    const stateFifteen = instance.stateButtons.get(15) as HTMLButtonElement;
    expect(onSelect).toHaveBeenLastCalledWith({ n: 15 });
    expect(document.activeElement).toBe(stateFifteen);

    keydown(stateFifteen, "End");
    const stateZero = instance.stateButtons.get(0) as HTMLButtonElement;
    expect(onSelect).toHaveBeenLastCalledWith({ n: 0 });
    expect(document.activeElement).toBe(stateZero);
  });

  it("validates updates, keeps SVG identity, and destroys only its own DOM", () => {
    const { instance } = createLadder({ n: 1 });
    const sibling = document.createElement("span");
    host.append(sibling);
    const svg = host.querySelector("svg[data-energy-scale]");

    instance.setSelectedState({ n: 15 });
    expect(host.querySelector("svg[data-energy-scale]")).toBe(svg);
    expect(instance.stateButtons.get(15)?.getAttribute("aria-current")).toBe(
      "true",
    );
    expect(() => instance.setSelectedState({ n: 16 })).toThrow(RangeError);

    instance.destroy();
    ladder = null;
    expect(host.contains(sibling)).toBe(true);
    expect(host.querySelector(".energy-ladder")).toBeNull();
    expect(host.hasAttribute("data-energy-ladder")).toBe(false);
    expect(host.dataset.stateN).toBeUndefined();
    expect(host.dataset.stateColor).toBeUndefined();
    expect(host.style.getPropertyValue("--state-color")).toBe("");
    expect(instance.root.dataset.stateColor).toBeUndefined();
    expect(instance.root.style.getPropertyValue("--state-color")).toBe("");
  });
});
