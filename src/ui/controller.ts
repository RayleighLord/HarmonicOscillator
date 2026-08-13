import type { AppState, PlotMode, QuantumState } from "../types";
import { assertPlotMode, assertQuantumState } from "../types";

export const DEFAULT_QUANTUM_STATE: Readonly<QuantumState> = Object.freeze({
  n: 0,
});
export const DEFAULT_PLOT_MODE: PlotMode = "eigenstate";

export type AppStateListener = (state: Readonly<AppState>) => void;

function copyQuantumState(state: QuantumState): QuantumState {
  return { n: state.n };
}

function copyAppState(state: AppState): AppState {
  return {
    selectedState: copyQuantumState(state.selectedState),
    plotMode: state.plotMode,
    uiHidden: state.uiHidden,
  };
}

/**
 * Synchronous owner of the small amount of accepted state shared by the
 * ladder, plot, and clean-view controls. Public snapshots are detached so a
 * consumer cannot mutate the controller's accepted state.
 */
export class AppController {
  private state: AppState;
  private readonly listeners = new Set<AppStateListener>();

  constructor(initial: Partial<AppState> = {}) {
    const selectedState = initial.selectedState ?? DEFAULT_QUANTUM_STATE;
    const plotMode = initial.plotMode ?? DEFAULT_PLOT_MODE;
    assertQuantumState(selectedState);
    assertPlotMode(plotMode);

    this.state = {
      selectedState: copyQuantumState(selectedState),
      plotMode,
      uiHidden: initial.uiHidden ?? false,
    };
  }

  getState(): AppState {
    return copyAppState(this.state);
  }

  subscribe(listener: AppStateListener, emitImmediately = true): () => void {
    this.listeners.add(listener);

    if (emitImmediately) {
      listener(this.getState());
    }

    return () => {
      this.listeners.delete(listener);
    };
  }

  selectState(selectedState: QuantumState): boolean {
    assertQuantumState(selectedState);
    if (selectedState.n === this.state.selectedState.n) {
      return false;
    }

    this.state = {
      ...this.state,
      selectedState: copyQuantumState(selectedState),
    };
    this.emit();
    return true;
  }

  setPlotMode(plotMode: PlotMode): boolean {
    assertPlotMode(plotMode);
    if (plotMode === this.state.plotMode) {
      return false;
    }

    this.state = { ...this.state, plotMode };
    this.emit();
    return true;
  }

  setUiHidden(uiHidden: boolean): boolean {
    if (uiHidden === this.state.uiHidden) {
      return false;
    }

    this.state = { ...this.state, uiHidden };
    this.emit();
    return true;
  }

  toggleUiHidden(): boolean {
    return this.setUiHidden(!this.state.uiHidden);
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      listener(this.getState());
    }
  }
}
