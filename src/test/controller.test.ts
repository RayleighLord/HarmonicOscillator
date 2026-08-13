import { describe, expect, it, vi } from "vitest";

import {
  AppController,
  DEFAULT_PLOT_MODE,
  DEFAULT_QUANTUM_STATE,
} from "../ui/controller";
import type { AppState } from "../types";

describe("AppController", () => {
  it("starts at the ground-state eigenstate with the interface visible", () => {
    const controller = new AppController();

    expect(DEFAULT_QUANTUM_STATE).toEqual({ n: 0 });
    expect(DEFAULT_PLOT_MODE).toBe("eigenstate");
    expect(controller.getState()).toEqual({
      selectedState: { n: 0 },
      plotMode: "eigenstate",
      uiHidden: false,
    });
  });

  it("emits detached snapshots synchronously and supports unsubscribe", () => {
    const controller = new AppController({ selectedState: { n: 2 } });
    const listener = vi.fn<(state: Readonly<AppState>) => void>();
    const unsubscribe = controller.subscribe(listener);

    expect(listener).toHaveBeenCalledOnce();
    const snapshot = listener.mock.calls[0]?.[0];
    expect(snapshot).toBeDefined();
    if (snapshot) {
      (snapshot.selectedState as { n: number }).n = 7;
    }
    expect(controller.getState().selectedState).toEqual({ n: 2 });

    expect(controller.selectState({ n: 5 })).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[1]?.[0]).toEqual({
      selectedState: { n: 5 },
      plotMode: "eigenstate",
      uiHidden: false,
    });

    unsubscribe();
    controller.selectState({ n: 6 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("can subscribe without an immediate emission", () => {
    const controller = new AppController();
    const listener = vi.fn();

    controller.subscribe(listener, false);
    expect(listener).not.toHaveBeenCalled();
    controller.selectState({ n: 1 });
    expect(listener).toHaveBeenCalledOnce();
  });

  it("changes plot mode synchronously and does not emit repeated values", () => {
    const controller = new AppController();
    const listener = vi.fn();
    controller.subscribe(listener, false);

    expect(controller.selectState({ n: 0 })).toBe(false);
    expect(controller.setPlotMode("eigenstate")).toBe(false);
    expect(controller.setUiHidden(false)).toBe(false);
    expect(listener).not.toHaveBeenCalled();

    expect(controller.setPlotMode("probabilityDensity")).toBe(true);
    expect(controller.getState().plotMode).toBe("probabilityDensity");
    expect(controller.setUiHidden(true)).toBe(true);
    expect(controller.toggleUiHidden()).toBe(true);
    expect(controller.getState().uiHidden).toBe(false);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("rejects invalid initial and selected quantum states", () => {
    expect(
      new AppController({ selectedState: { n: 15 } }).getState().selectedState,
    ).toEqual({ n: 15 });
    expect(() => new AppController({ selectedState: { n: -1 } })).toThrow(
      RangeError,
    );
    expect(() => new AppController({ selectedState: { n: 16 } })).toThrow(
      RangeError,
    );
    expect(() => new AppController({ selectedState: { n: 2.5 } })).toThrow(
      RangeError,
    );

    const controller = new AppController();
    expect(() => controller.selectState({ n: Number.NaN })).toThrow(RangeError);
    expect(controller.getState().selectedState).toEqual({ n: 0 });
  });

  it("accepts both modes initially and rejects invalid plot modes", () => {
    expect(
      new AppController({ plotMode: "probabilityDensity" }).getState(),
    ).toEqual({
      selectedState: { n: 0 },
      plotMode: "probabilityDensity",
      uiHidden: false,
    });

    expect(
      () => new AppController({ plotMode: "invalid" as never }),
    ).toThrow(RangeError);

    const controller = new AppController();
    expect(() => controller.setPlotMode("invalid" as never)).toThrow(
      RangeError,
    );
    expect(controller.getState().plotMode).toBe("eigenstate");
  });
});
