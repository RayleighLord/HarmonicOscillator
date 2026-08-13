# AGENTS.md

## Project purpose

This is a static, framework-free Vite application for exploring the exact one-dimensional quantum
harmonic-oscillator eigenstates and probability densities from `n = 0` through `n = 15`. It must remain usable without a
backend and deploy safely at a GitHub Pages repository subpath.

## Mathematical invariants

- Allowed states have an integer quantum number satisfying `0 <= n <= 15`.
- Display `E_n = \hbar\omega(n + 1/2)` and `d = \sqrt{\hbar/(m\omega)}` symbolically. The
  formula card must not substitute the selected numerical value of `n`.
- Write the physical eigenstate as
  `psi_n(x) = H_n(x/d) exp(-x^2/(2d^2)) / (pi^(1/4) sqrt(2^n n! d))`, retaining its
  normalization coefficient, Hermite polynomial, and Gaussian exponential as separate
  multiplicative factors. Write the physical probability density as
  `|psi_n(x)|^2 = H_n^2(x/d) exp(-x^2/d^2) / (sqrt(pi) 2^n n! d)`, retaining its
  normalization coefficient, squared Hermite polynomial, and Gaussian exponential as separate
  multiplicative factors.
- Use the normalized dimensionless eigenfunction, with `xi = x/d`,
  `phi_n(xi) = H_n(xi) exp(-xi^2/2) / (pi^(1/4) sqrt(2^n n!))`, evaluated with its stable
  three-term recurrence rather than direct high-order Hermite polynomials and factorials.
- Default to plotting the signed eigenstate on the common zero axis. Let the user switch between
  `psi_n` and `|psi_n|^2`; synchronize the plot and the generic symbolic formula without changing
  the selected quantum state. Plot the eigenstate as `y = 15 phi_n(xi)` and the density as
  `y = 20 |phi_n(xi)|^2`. Both plotted quantities
  remain independent of the selected energy. Only the horizontal energy segment
  rises to `E_n/(\hbar\omega) = n + 1/2`. Apart from the requested italic `E` at the right of the
  fixed-width energy line and `V(x)` beside the potential, keep the plot free of other explanatory
  text and numeric tick labels. Keep its
  horizontal domain wide enough to show the tails over `-7 <= xi <= 7`.
- The classical turning points are `xi = +/-sqrt(2n + 1)`. The displayed forbidden probability is
  the normalized two-tail integral beyond those points and must be computed independently of the
  finite plotting domain. Use the same horizontal extent for the colored energy line in every state,
  keep the markers at the exact turning points, and place italic `E` just to the line's right.

## Architecture

- Keep DOM wiring, KaTeX rendering, and application lifecycle in `src/app.ts`.
- Keep accepted application state and synchronous subscriptions in `src/ui/controller.ts`.
- Keep pure oscillator mathematics and plot sampling in `src/math/`.
- Keep the retained SVG plot in `src/plot/` and the semantic energy selector in `src/ladder/`.
- Preserve Vite's relative `base: "./"` and the single test/build/deploy workflow.

## UX and verification

- The plot is the centered, dominant full-viewport visualization. The left ladder is an overlay and
  must not reserve a layout column or shift the plot away from the viewport center. Keep the larger
  arrowheads on the shared coordinate axes and use the selected state's color for either plotted quantity.
- Keep all sixteen energy rungs as native, 44-pixel-minimum buttons labeled in rendered mathematics
  from `n = 0` through `n = 15`. Fit the denser rungs within the existing ladder footprint rather
  than enlarging the ladder. Selection must be communicated with text and `aria-current`, not color
  alone.
- Preserve Arrow, Home, and End navigation in the ladder and the clean-view toggle with its `H`
  shortcut. On mobile, also support Left and Right navigation in visual rung order. The compact
  restore control must remain available when the rest of the UI is hidden.
- On screens at or below 800 pixels, place the plot before a horizontally scrollable, nonoverlapping
  ladder, keep the selected rung visible after user interaction, and prevent document-level
  horizontal overflow or clipped mathematical formulas.
- Do not add numerical parameter controls, animation, a numerical Schrodinger solver, a backend,
  a worker, or Three.js.
- Run unit tests, typecheck, production build, browser smoke tests, and desktop/mobile visual checks
  for changes that affect mathematics, interactions, or layout.
