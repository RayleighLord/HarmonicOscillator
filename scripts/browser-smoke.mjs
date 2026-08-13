import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const host = "127.0.0.1";
const port = Number(process.env.BROWSER_SMOKE_PORT ?? 30_000 + (process.pid % 20_000));
const repositoryPath = "/HarmonicOscillator/";
const baseUrl = `http://${host}:${port}${repositoryPath}`;
const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const artifactDir = new URL("../output/playwright/", import.meta.url);
const viteBin = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const requestedChromePath = process.env.CHROME_PATH;
const systemChromeCandidates = [
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
];
const executablePath = requestedChromePath ?? systemChromeCandidates.find((path) => existsSync(path));

const STATE_COUNT = 16;
const EXPECTED_PROBABILITIES = Object.freeze([
  0.1572992070502851,
  0.1116102250947126,
  0.09506943488572631,
  0.08548286439326404,
  0.07892635105632459,
  0.07403423706613295,
  0.07018092810506244,
  0.06703127879070187,
  0.06438634028180622,
  0.062119077324407704,
  0.06014381449057189,
  0.058400255297394704,
  0.056844489174645504,
  0.055443629098852427,
  0.054172460072215545,
  0.053011260989504497
]);
const EXPECTED_STATE_COLORS = Object.freeze([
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
  "#8995c5"
]);
const ENERGY_TEX = String.raw`E_n=\hbar\omega\left(n+\frac{1}{2}\right)`;
const EIGENSTATE_TEX = String.raw`\psi_n(x)=\frac{1}{\pi^{1/4}\sqrt{2^n n!\,d}}\,H_n\!\left(\frac{x}{d}\right)\exp\!\left(-\frac{x^2}{2d^2}\right)`;
const DENSITY_TEX = String.raw`\left|\psi_n(x)\right|^2=\frac{1}{\sqrt{\pi}\,2^n n!\,d}\,H_n^2\!\left(\frac{x}{d}\right)\exp\!\left(-\frac{x^2}{d^2}\right)`;
const LENGTH_TEX = String.raw`d=\sqrt{\frac{\hbar}{m\omega}}`;
const MODES = Object.freeze({
  eigenstate: Object.freeze({
    label: "Eigenstate",
    tex: EIGENSTATE_TEX,
    curveName: "eigenstate",
    selector: '[data-eigenstate-path="true"]',
    scale: 15
  }),
  probabilityDensity: Object.freeze({
    label: "Probability density",
    tex: DENSITY_TEX,
    curveName: "probability density",
    selector: '[data-probability-density-path="true"]',
    scale: 20
  })
});
const PLOT = Object.freeze({
  xMin: -7,
  xMax: 7,
  yMin: -10.5,
  yMax: 17.5,
  left: 84,
  right: 942,
  top: 58,
  bottom: 618
});
const ENERGY_LINE_MIN_XI = -6;
const ENERGY_LINE_MAX_XI = 6;
const ENERGY_LABEL_XI = 6.12;
const ENERGY_LABEL_WIDTH = 48;
const ENERGY_LABEL_HEIGHT = 40;
const POTENTIAL_LABEL_XI = 4.65;
const POTENTIAL_LABEL_Y = 9;
const POTENTIAL_LABEL_WIDTH = 64;
const POTENTIAL_LABEL_HEIGHT = 40;
const AXIS_ARROW_MARKER_SIZE = 18;
const TURNING_MARKER_RADIUS = 3.5;
const POTENTIAL_SAMPLE_COUNT = 561;
const STATE_SAMPLE_COUNT = 673;
const DESKTOP_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 1440, height: 900 }),
  Object.freeze({ width: 1280, height: 720 })
]);
const MOBILE_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 320, height: 568, label: "320x568 portrait" }),
  Object.freeze({ width: 390, height: 844, label: "390x844 portrait" }),
  Object.freeze({ width: 430, height: 932, label: "430x932 portrait" }),
  Object.freeze({ width: 667, height: 375, label: "667x375 landscape" })
]);

if (requestedChromePath) {
  assert.ok(existsSync(requestedChromePath), `CHROME_PATH does not exist: ${requestedChromePath}`);
}

await mkdir(artifactDir, { recursive: true });

const preview = spawn(
  process.execPath,
  [
    viteBin,
    "preview",
    "--base",
    repositoryPath,
    "--host",
    host,
    "--port",
    `${port}`,
    "--strictPort"
  ],
  { cwd: projectRoot, stdio: ["ignore", "inherit", "inherit"] }
);

let browser;

try {
  await waitForServer(baseUrl, preview);
  browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {})
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      browserErrors.push(`console: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => browserErrors.push(`page: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await waitForState(page, 0);

  const initial = await assertInitialComposition(page);
  await assertEveryState(page, initial, "eigenstate");
  await assertModeSwitch(page, initial, "probabilityDensity", STATE_COUNT - 1);
  await assertEveryState(page, initial, "probabilityDensity");
  await assertModeSwitch(page, initial, "eigenstate", STATE_COUNT - 1);
  await assertPointerAndKeyboardSelection(page);
  await assertUiVisibility(page);
  await assertDesktopLayoutMatrix(page);
  await page.setViewportSize(DESKTOP_VIEWPORTS[0]);
  await selectModeAndState(page, "eigenstate", 0);
  await page.screenshot({
    path: new URL("browser-smoke-desktop.png", artifactDir).pathname,
    fullPage: true
  });
  await assertMobileLayoutMatrix(page);

  assert.deepEqual(browserErrors, [], `Browser errors:\n${browserErrors.join("\n")}`);
  console.log(
    `Browser smoke checks passed for all ${STATE_COUNT} harmonic-oscillator states in eigenstate and probability-density modes.`
  );
} finally {
  await browser?.close();
  preview.kill("SIGTERM");
  await waitForExit(preview);
}

async function assertInitialComposition(page) {
  assert.equal(await page.title(), "Harmonic Oscillator");
  assert.equal(await page.locator("#oscillator-stage").getAttribute("data-state-n"), "0");
  assert.equal(await page.locator("#oscillator-stage").getAttribute("data-energy"), "0.5");
  assert.equal(await page.locator("#energy-ladder").getAttribute("data-state-n"), "0");
  assert.equal(await page.locator('[data-energy-state]').count(), STATE_COUNT);
  const descendingStates = Array.from({ length: STATE_COUNT }, (_, index) => STATE_COUNT - 1 - index);
  assert.deepEqual(
    await page.locator('[data-energy-state]').evaluateAll((buttons) =>
      buttons.map((button) => ({
        n: button.getAttribute("data-n"),
        tag: button.tagName,
        type: button.getAttribute("type"),
        ariaLabel: button.getAttribute("aria-label")
      }))
    ),
    descendingStates.map((n) => ({
      n: String(n),
      tag: "BUTTON",
      type: "button",
      ariaLabel: `Select state n = ${n}; energy ${(n + 0.5).toFixed(1)} h-bar omega`
    }))
  );
  assert.deepEqual(
    await page.locator('[data-energy-state] .energy-ladder__state-label annotation').allTextContents(),
    descendingStates.map((n) => `n=${n}`),
    "Every ladder label must be rendered by KaTeX with its expected MathML annotation"
  );
  assert.equal(
    await page.locator('[data-energy-state] .energy-ladder__state-label .katex').count(),
    STATE_COUNT,
    "Every ladder label must expose rendered KaTeX"
  );
  assert.equal(await page.locator('[data-energy-state][aria-current="true"]').count(), 1);
  assert.equal(
    await page.locator('[data-energy-state][aria-current="true"]').getAttribute("data-n"),
    "0"
  );

  const buttonHeights = await page.locator('[data-energy-state]').evaluateAll((buttons) =>
    buttons.map((button) => button.getBoundingClientRect().height)
  );
  assert.equal(
    buttonHeights.every((height) => height >= 44),
    true,
    `Every energy rung must be at least 44px high; received ${buttonHeights.join(", ")}`
  );

  const ladderGeometry = await page.evaluate(() => {
    const host = document.querySelector("#energy-ladder")?.getBoundingClientRect();
    const scale = document.querySelector('[data-energy-scale]');
    const buttons = [...document.querySelectorAll('[data-energy-state]')].map((button) => {
      const bounds = button.getBoundingClientRect();
      return bounds.top + bounds.height / 2;
    });
    if (!host || !(scale instanceof SVGElement)) {
      return null;
    }
    return {
      hostHeight: host.height,
      scaleViewBox: scale.getAttribute("viewBox"),
      buttonCenters: buttons
    };
  });
  assert.ok(ladderGeometry);
  assert.equal(ladderGeometry.scaleViewBox, "0 0 240 400");
  assert.ok(ladderGeometry.hostHeight <= 609, "The sixteen-state ladder must retain its existing footprint");
  assert.equal(await page.locator('[data-energy-guide]').count(), STATE_COUNT);
  const adjacentRungSpacing = ladderGeometry.buttonCenters.slice(1).map(
    (center, index) => center - ladderGeometry.buttonCenters[index]
  );
  assert.equal(
    adjacentRungSpacing.every((spacing) => spacing > 0 && spacing < 44),
    true,
    `The sixteen 44px targets should be compressed within the fixed ladder; received ${adjacentRungSpacing.join(", ")}`
  );

  await assertModeControls(page, "eigenstate");

  const stage = page.locator("#oscillator-stage");
  const svg = stage.locator('svg[data-plot-svg="true"]');
  assert.equal(await svg.count(), 1);
  assert.equal(
    await stage.getAttribute("aria-label"),
    "Harmonic oscillator potential and selected eigenstate"
  );
  assert.equal(await stage.getAttribute("data-oscillator-plot"), "true");
  assert.equal(await stage.getAttribute("data-plot-mode"), "eigenstate");
  assert.equal(await page.locator("#app-shell").getAttribute("data-plot-mode"), "eigenstate");
  assert.equal(await svg.getAttribute("viewBox"), "0 0 1000 700");
  assert.equal(
    await svg.locator("title").textContent(),
    "Harmonic oscillator potential and eigenstate"
  );
  assert.match((await svg.locator("desc").textContent()) ?? "", /behind the eigenstate/i);
  assert.match((await page.locator("#plot-description").textContent()) ?? "", /signed eigenstate/i);
  assert.equal(await page.locator('[data-potential-path="true"]').count(), 1);
  assert.equal(await page.locator('[data-state-curve-path="true"]').count(), 1);
  assert.equal(await page.locator('[data-eigenstate-path="true"]').count(), 1);
  assert.equal(await page.locator('[data-probability-density-path]').count(), 0);
  assert.equal(await page.locator('[data-wavefunction-path]').count(), 0, "The retired wavefunction path hook must be absent");
  assert.equal(await page.locator("#density-math, #wavefunction-math").count(), 0, "Retired fixed formula hosts must be absent");
  assert.equal(await page.locator('[data-turning-marker]').count(), 2);
  assert.equal(await page.locator('[data-energy-line="true"]').count(), 1);
  assert.equal(await page.locator('[data-energy-label="true"]').count(), 1);
  assert.equal(await page.locator('[data-potential-label="true"]').count(), 1);
  assert.equal(await page.locator('[data-axis-arrow="true"]').count(), 1);

  const energyLabel = page.locator('[data-energy-label="true"]');
  const energyLabelMath = energyLabel.locator('[data-plot-math-label="energy"]');
  const potentialLabel = page.locator('[data-potential-label="true"]');
  const potentialLabelMath = potentialLabel.locator('[data-plot-math-label="potential"]');
  assert.equal(await svg.locator("text").count(), 0, "Plot labels must use KaTeX in foreignObject, not SVG text");
  assert.equal(await svg.locator("foreignObject").count(), 2, "The plot must contain only the E and V(x) math labels");
  assert.equal(await energyLabelMath.locator(".katex").count(), 1, "The energy label must be rendered by KaTeX");
  assert.equal(await potentialLabelMath.locator(".katex").count(), 1, "The potential label must be rendered by KaTeX");
  assert.equal(
    await energyLabelMath.locator('annotation[encoding="application/x-tex"]').textContent(),
    "E",
    "The energy label must retain its TeX source"
  );
  assert.equal(
    await potentialLabelMath.locator('annotation[encoding="application/x-tex"]').textContent(),
    "V(x)",
    "The potential label must retain its TeX source"
  );
  assert.equal(
    await energyLabelMath.evaluate((element) => element.namespaceURI),
    "http://www.w3.org/1999/xhtml",
    "The KaTeX energy host must use the XHTML namespace"
  );
  assert.equal(
    await potentialLabelMath.evaluate((element) => element.namespaceURI),
    "http://www.w3.org/1999/xhtml",
    "The KaTeX potential host must use the XHTML namespace"
  );
  assert.equal(await energyLabel.evaluate((element) => element.classList.contains("energy-label")), true);
  assert.equal(await energyLabel.getAttribute("aria-hidden"), "true");
  assert.equal(await potentialLabel.evaluate((element) => element.classList.contains("potential-label")), true);
  assert.equal(await potentialLabel.getAttribute("aria-hidden"), "true");
  assertClose(Number(await energyLabel.getAttribute("x")), xToView(ENERGY_LABEL_XI), 0.002, "energy-label x");
  assertClose(
    Number(await energyLabel.getAttribute("y")) + Number(await energyLabel.getAttribute("height")) / 2,
    yToView(0.5),
    0.002,
    "initial energy-label vertical center"
  );
  assert.equal(Number(await energyLabel.getAttribute("width")), ENERGY_LABEL_WIDTH);
  assert.equal(Number(await energyLabel.getAttribute("height")), ENERGY_LABEL_HEIGHT);
  assertClose(Number(await potentialLabel.getAttribute("x")), xToView(POTENTIAL_LABEL_XI), 0.002, "potential-label x");
  assertClose(
    Number(await potentialLabel.getAttribute("y")),
    yToView(POTENTIAL_LABEL_Y) - POTENTIAL_LABEL_HEIGHT / 2,
    0.002,
    "potential-label y"
  );
  assert.equal(Number(await potentialLabel.getAttribute("width")), POTENTIAL_LABEL_WIDTH);
  assert.equal(Number(await potentialLabel.getAttribute("height")), POTENTIAL_LABEL_HEIGHT);
  assert.ok(
    Number(await energyLabel.getAttribute("x")) > xToView(ENERGY_LINE_MAX_XI),
    "The energy label must sit to the right of the fixed energy segment"
  );
  assert.ok(
    PLOT.right - xToView(ENERGY_LINE_MAX_XI) < 82,
    "The longer energy segment must reach close to the positive x-axis arrow"
  );
  assert.ok(
    Number(await energyLabel.getAttribute("x")) + ENERGY_LABEL_WIDTH < PLOT.right,
    "The energy label must remain within the plot"
  );
  assert.ok(
    Number(await potentialLabel.getAttribute("x")) > xToView(0) &&
      Number(await potentialLabel.getAttribute("x")) + POTENTIAL_LABEL_WIDTH < PLOT.right,
    "The potential label must remain in the right half of the plot"
  );
  assert.ok(
    Number(await potentialLabel.getAttribute("y")) > PLOT.top &&
      Number(await potentialLabel.getAttribute("y")) + POTENTIAL_LABEL_HEIGHT < yToView(0),
    "The potential label must remain in the upper half of the plot"
  );

  const arrow = await page.locator('[data-axis-arrow="true"]').evaluate((element) => ({
    markerWidth: Number(element.getAttribute("markerWidth")),
    markerHeight: Number(element.getAttribute("markerHeight")),
    refX: Number(element.getAttribute("refX")),
    refY: Number(element.getAttribute("refY")),
    viewBox: element.getAttribute("viewBox")
  }));
  assert.equal(arrow.markerWidth, AXIS_ARROW_MARKER_SIZE, "The x and y axes must use the enlarged arrowhead width");
  assert.equal(arrow.markerHeight, AXIS_ARROW_MARKER_SIZE, "The x and y axes must use the enlarged arrowhead height");
  assert.equal(arrow.viewBox, "0 0 10 10");
  assert.ok(Number.isFinite(arrow.refX) && Number.isFinite(arrow.refY));
  assert.deepEqual(
    await page.locator("[data-turning-marker]").evaluateAll((markers) =>
      markers.map((marker) => Number(marker.getAttribute("r")))
    ),
    [TURNING_MARKER_RADIUS, TURNING_MARKER_RADIUS],
    "Both classical turning-point circles must use the reduced radius"
  );

  const axes = await page.locator("[data-plot-axis]").evaluateAll((elements) =>
    elements.map((element) => ({
      axis: element.getAttribute("data-plot-axis"),
      markerEnd: element.getAttribute("marker-end"),
      x1: Number(element.getAttribute("x1")),
      x2: Number(element.getAttribute("x2")),
      y1: Number(element.getAttribute("y1")),
      y2: Number(element.getAttribute("y2"))
    }))
  );
  assert.deepEqual(
    axes.map(({ axis, markerEnd }) => ({ axis, markerEnd })),
    [
      { axis: "x", markerEnd: "url(#oscillator-plot-axis-arrow)" },
      { axis: "y", markerEnd: "url(#oscillator-plot-axis-arrow)" }
    ]
  );
  assertClose(axes[0]?.x1, PLOT.left, 0.002, "x-axis left endpoint");
  assertClose(axes[0]?.x2, PLOT.right, 0.002, "x-axis right endpoint");
  assertClose(axes[0]?.y1, yToView(0), 0.002, "x-axis origin y1");
  assertClose(axes[0]?.y2, yToView(0), 0.002, "x-axis origin y2");
  assertClose(axes[1]?.x1, xToView(0), 0.002, "y-axis origin x1");
  assertClose(axes[1]?.x2, xToView(0), 0.002, "y-axis origin x2");
  assertClose(axes[1]?.y1, PLOT.bottom, 0.002, "y-axis bottom endpoint");
  assertClose(axes[1]?.y2, PLOT.top, 0.002, "y-axis top endpoint");

  await assertPlotHasNoRemovedDecorations(page);

  const potentialPath = await page.locator('[data-potential-path="true"]').getAttribute("d");
  assertValidPath(potentialPath, POTENTIAL_SAMPLE_COUNT, "potential");
  const initialCurvePath = await page.locator('[data-state-curve-path="true"]').getAttribute("d");
  const initialCurve = assertValidPath(initialCurvePath, STATE_SAMPLE_COUNT, "n = 0 eigenstate");
  assertClose(initialCurve[0]?.x, PLOT.left, 0.002, "initial eigenstate domain start");
  assertClose(initialCurve.at(-1)?.x, PLOT.right, 0.002, "initial eigenstate domain end");
  const initialCenter = initialCurve[(STATE_SAMPLE_COUNT - 1) / 2];
  assert.ok(initialCenter);
  assertClose(
    initialCenter.y,
    yToView(MODES.eigenstate.scale * Math.PI ** -0.25),
    0.002,
    "ground-state eigenstate peak"
  );
  assert.equal(
    initialCurve.every(({ y }) => y <= yToView(0) + 0.002),
    true,
    "The n = 0 eigenstate must retain its positive Gaussian sign"
  );

  await svg.evaluate((element) => element.setAttribute("data-smoke-retained", "true"));
  await page.locator('[data-state-curve-path="true"]').evaluate((element) =>
    element.setAttribute("data-smoke-curve-retained", "true")
  );
  await page.locator('[data-energy-line="true"]').evaluate((element) =>
    element.setAttribute("data-smoke-energy-retained", "true")
  );
  await energyLabel.evaluate((element) =>
    element.setAttribute("data-smoke-energy-label-retained", "true")
  );
  await energyLabelMath.evaluate((element) =>
    element.setAttribute("data-smoke-energy-math-retained", "true")
  );
  await potentialLabel.evaluate((element) =>
    element.setAttribute("data-smoke-potential-label-retained", "true")
  );
  await potentialLabelMath.evaluate((element) =>
    element.setAttribute("data-smoke-potential-math-retained", "true")
  );
  await page.locator('[data-turning-marker="left"]').evaluate((element) =>
    element.setAttribute("data-smoke-left-marker-retained", "true")
  );
  await page.locator('[data-turning-marker="right"]').evaluate((element) =>
    element.setAttribute("data-smoke-right-marker-retained", "true")
  );

  const formulae = {
    energy: await page.locator("#energy-math annotation").textContent(),
    state: await page.locator("#state-formula-math annotation").textContent(),
    length: await page.locator("#length-math annotation").textContent()
  };
  assert.equal(formulae.energy, ENERGY_TEX);
  assert.equal(formulae.state, EIGENSTATE_TEX);
  assert.equal(formulae.length, LENGTH_TEX);
  assert.equal((await page.locator("#state-formula-label").textContent())?.trim(), "Eigenstate");
  assert.match(formulae.energy ?? "", /E_n=.*\(n\+/);
  assert.doesNotMatch(formulae.energy ?? "", /E_(?:\{(?:1[0-5]|[0-9])\}|(?:1[0-5]|[0-9]))|\\left\((?:1[0-5]|[0-9])\+/);
  assert.match(formulae.state ?? "", /\\psi_n\(x\)/);
  assert.doesNotMatch(formulae.state ?? "", /\\psi_(?:\{(?:1[0-5]|[0-9])\}|(?:1[0-5]|[0-9]))/);
  assert.equal((await page.locator(".formula-length .formula-label").textContent())?.trim(), "Length scale");

  assert.equal((await page.locator("#probability-value").textContent())?.trim(), "15.73%");
  assertClose(
    Number(await page.locator("#probability-value").getAttribute("data-probability")),
    EXPECTED_PROBABILITIES[0],
    5e-12,
    "initial forbidden probability"
  );

  const initialPaint = await computedPlotPaint(page, EXPECTED_STATE_COLORS[0]);
  assert.equal(initialPaint.curveStrokeWidth, "5.1px", "The eigenstate stroke must retain the emphasized width");
  assert.equal(initialPaint.curve, initialPaint.expectedState, "The eigenstate must use the selected-state color");
  assert.equal(initialPaint.energyLabel, initialPaint.expectedState, "The energy label must use the selected-state color");
  assert.notEqual(initialPaint.potentialLabel, initialPaint.expectedState, "The potential label must remain neutral");
  assert.notEqual(
    initialPaint.potential,
    initialPaint.expectedState,
    "The neutral potential must not use the selected eigenstate color"
  );

  return {
    potentialPath,
    potentialPaint: initialPaint.potential,
    potentialLabelPaint: initialPaint.potentialLabel,
    formulae,
    initialEigenstatePath: initialCurvePath,
    plotLabelFormulae: { energy: "E", potential: "V(x)" }
  };
}

async function assertEveryState(page, initial, mode) {
  const modeConfig = MODES[mode];
  assert.ok(modeConfig, `Unknown plot mode ${mode}`);
  await waitForMode(page, mode);
  await assertModeControls(page, mode);

  const curvePaths = new Set();
  const observedMetadataColors = new Set();
  const observedCurvePaints = new Set();
  const observedEnergyLineStarts = new Set();
  const observedEnergyLineEnds = new Set();
  const observedEnergyLabelXs = new Set();

  for (let n = 0; n < STATE_COUNT; n += 1) {
    await page.locator(`[data-energy-state][data-n="${n}"]`).click();
    await waitForState(page, n);
    await waitForMode(page, mode);

    const stage = page.locator("#oscillator-stage");
    const svg = page.locator('svg[data-plot-svg="true"]');
    const energy = n + 0.5;
    const turningPoint = Math.sqrt(2 * n + 1);
    const expectedProbability = EXPECTED_PROBABILITIES[n];
    const expectedPercentage = `${(expectedProbability * 100).toFixed(2)}%`;
    const expectedColor = EXPECTED_STATE_COLORS[n];

    assert.equal(await stage.getAttribute("data-state-n"), String(n));
    assert.equal(await stage.getAttribute("data-plot-mode"), mode);
    assert.equal(await page.locator("#app-shell").getAttribute("data-plot-mode"), mode);
    assert.equal(await svg.getAttribute("data-plot-mode"), mode);
    assertClose(Number(await stage.getAttribute("data-energy")), energy, 1e-12, `n = ${n} energy`);
    assertClose(
      Number(await stage.getAttribute("data-turning-point")),
      turningPoint,
      5e-12,
      `n = ${n} turning point`
    );
    assertClose(
      Number(await stage.getAttribute("data-forbidden-probability")),
      expectedProbability,
      5e-12,
      `n = ${n} plot probability`
    );
    assertClose(
      Number(await page.locator("#probability-value").getAttribute("data-probability")),
      expectedProbability,
      5e-12,
      `n = ${n} card probability`
    );
    assert.equal((await page.locator("#probability-value").textContent())?.trim(), expectedPercentage);
    assert.match(
      (await page.locator("#interaction-status").textContent()) ?? "",
      new RegExp(`${modeConfig.label} for state n = ${n} selected`, "i")
    );

    const selected = page.locator('[data-energy-state][aria-current="true"]');
    assert.equal(await selected.count(), 1);
    assert.equal(await selected.getAttribute("data-n"), String(n));
    assert.equal(await selected.getAttribute("tabindex"), "0");
    assert.equal(
      await page.locator('[data-energy-state]:not([aria-current="true"])[tabindex="-1"]').count(),
      STATE_COUNT - 1
    );

    assert.equal(await page.locator('svg[data-plot-svg="true"][data-smoke-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-state-curve-path="true"][data-smoke-curve-retained="true"]').count(), 1);
    assert.equal(await page.locator(modeConfig.selector).count(), 1);
    assert.equal(
      await page.locator(mode === "eigenstate" ? '[data-probability-density-path]' : '[data-eigenstate-path]').count(),
      0
    );
    assert.equal(await page.locator('[data-wavefunction-path]').count(), 0);
    assert.equal(await page.locator('[data-energy-line="true"][data-smoke-energy-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-energy-label="true"][data-smoke-energy-label-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-plot-math-label="energy"][data-smoke-energy-math-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-potential-label="true"][data-smoke-potential-label-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-plot-math-label="potential"][data-smoke-potential-math-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-turning-marker="left"][data-smoke-left-marker-retained="true"]').count(), 1);
    assert.equal(await page.locator('[data-turning-marker="right"][data-smoke-right-marker-retained="true"]').count(), 1);
    assert.equal(await svg.getAttribute("aria-label"), `Oscillator ${modeConfig.curveName} n = ${n}`);
    assert.equal(await svg.locator("title").textContent(), `Harmonic oscillator potential and ${modeConfig.curveName}`);
    const svgDescription = (await svg.locator("desc").textContent()) ?? "";
    assert.match(svgDescription, new RegExp(`State n ${n}`));
    assert.match(svgDescription, new RegExp(modeConfig.curveName, "i"));
    assert.match(svgDescription, new RegExp(`vertical display magnification of ${modeConfig.scale.toFixed(1)}`));
    assert.match(svgDescription, /fixed y equals zero baseline/i);
    assert.match(svgDescription, new RegExp(`${expectedPercentage.replace("%", "")} percent`));
    assert.equal(await page.locator('[data-potential-path="true"]').getAttribute("d"), initial.potentialPath);
    await assertPlotHasNoRemovedDecorations(page);
    await assertModeControls(page, mode);

    const formulae = {
      energy: await page.locator("#energy-math annotation").textContent(),
      state: await page.locator("#state-formula-math annotation").textContent(),
      length: await page.locator("#length-math annotation").textContent()
    };
    assert.equal(formulae.energy, initial.formulae.energy, `Energy formula changed for ${mode}, n = ${n}`);
    assert.equal(formulae.state, modeConfig.tex, `State formula changed for ${mode}, n = ${n}`);
    assert.equal(formulae.length, initial.formulae.length, `Length formula changed for ${mode}, n = ${n}`);
    assert.equal((await page.locator("#state-formula-label").textContent())?.trim(), modeConfig.label);
    assert.doesNotMatch(
      formulae.state ?? "",
      new RegExp(`\\\\psi_(?:\\{${n}\\}|${n})(?!\\d)`),
      `The ${mode} formula must remain generic when n = ${n}`
    );
    assert.deepEqual(
      {
        energy: await page.locator('[data-plot-math-label="energy"] annotation').textContent(),
        potential: await page.locator('[data-plot-math-label="potential"] annotation').textContent()
      },
      initial.plotLabelFormulae,
      `Plot-label TeX changed after selecting n = ${n}`
    );
    await assertStateColorMetadata(page, n, expectedColor);
    observedMetadataColors.add(expectedColor);

    const paint = await computedPlotPaint(page, expectedColor);
    assert.equal(paint.curve, paint.expectedState, `${mode}, n = ${n} state-curve color`);
    assert.equal(paint.curveStrokeWidth, "5.1px", `${mode}, n = ${n} state-curve stroke width`);
    assert.equal(paint.energy, paint.expectedState, `n = ${n} energy-segment color`);
    assert.equal(paint.energyLabel, paint.expectedState, `n = ${n} energy-label color`);
    assert.deepEqual(
      paint.markers,
      [paint.expectedState, paint.expectedState],
      `n = ${n} turning-marker colors`
    );
    assert.equal(paint.potential, initial.potentialPaint, `n = ${n} neutral potential color changed`);
    assert.equal(paint.potentialLabel, initial.potentialLabelPaint, `n = ${n} neutral potential-label color changed`);
    assert.notEqual(paint.potential, paint.expectedState, `n = ${n} potential reused state color`);
    assert.notEqual(paint.potentialLabel, paint.expectedState, `n = ${n} potential label reused state color`);
    observedCurvePaints.add(paint.curve);

    const curvePath = await page.locator('[data-state-curve-path="true"]').getAttribute("d");
    const curve = assertValidPath(curvePath, STATE_SAMPLE_COUNT, `${mode}, n = ${n}`);
    curvePaths.add(curvePath);
    assertClose(curve[0]?.x, PLOT.left, 0.002, `${mode}, n = ${n} domain start`);
    assertClose(curve.at(-1)?.x, PLOT.right, 0.002, `${mode}, n = ${n} domain end`);
    const center = curve[(STATE_SAMPLE_COUNT - 1) / 2];
    assert.ok(center);
    assertClose(center.x, xToView(0), 0.002, `${mode}, n = ${n} center x`);
    const baselineY = yToView(0);
    const curveYCoordinates = curve.map(({ y }) => y);
    curve.forEach(({ y }, index) => {
      const xi = PLOT.xMin + ((PLOT.xMax - PLOT.xMin) * index) / (curve.length - 1);
      const phi = normalizedPhi(n, xi);
      const plottedValue = mode === "eigenstate" ? modeConfig.scale * phi : modeConfig.scale * phi ** 2;
      assertClose(y, yToView(plottedValue), 0.002, `${mode}, n = ${n}, sample ${index} geometry`);

      const mirror = curve[curve.length - 1 - index];
      assert.ok(mirror);
      const displacement = baselineY - y;
      const mirrorDisplacement = baselineY - mirror.y;
      const expectedMirrorDisplacement =
        mode === "probabilityDensity" || n % 2 === 0 ? displacement : -displacement;
      assertClose(
        mirrorDisplacement,
        expectedMirrorDisplacement,
        0.003,
        `${mode}, n = ${n}, parity samples ${index} and ${curve.length - 1 - index}`
      );
    });
    const centerPhi = normalizedPhi(n, 0);
    const expectedCenterValue =
      mode === "eigenstate" ? modeConfig.scale * centerPhi : modeConfig.scale * centerPhi ** 2;
    assertClose(center.y, yToView(expectedCenterValue), 0.002, `${mode}, n = ${n} center geometry`);
    assert.ok(Math.min(...curveYCoordinates) > PLOT.top + 10, `${mode}, n = ${n} must clear the top clip edge`);
    assert.ok(Math.max(...curveYCoordinates) < PLOT.bottom - 10, `${mode}, n = ${n} must clear the bottom clip edge`);
    if (mode === "probabilityDensity") {
      assert.equal(
        curveYCoordinates.every((y) => y <= baselineY + 0.002),
        true,
        `n = ${n} density must never extend below the zero baseline`
      );
    } else if (n > 0) {
      assert.equal(curveYCoordinates.some((y) => y < baselineY - 1), true, `n = ${n} needs a positive lobe`);
      assert.equal(curveYCoordinates.some((y) => y > baselineY + 1), true, `n = ${n} needs a negative lobe`);
    }
    assertClose(curve[0]?.y, baselineY, 1.2, `${mode}, n = ${n} left tail near baseline`);
    assertClose(curve.at(-1)?.y, baselineY, 1.2, `${mode}, n = ${n} right tail near baseline`);

    const expectedLeftMarkerX = xToView(-turningPoint);
    const expectedRightMarkerX = xToView(turningPoint);
    const expectedLineLeftX = xToView(ENERGY_LINE_MIN_XI);
    const expectedLineRightX = xToView(ENERGY_LINE_MAX_XI);
    const expectedLabelX = xToView(ENERGY_LABEL_XI);
    const expectedEnergyY = yToView(energy);
    observedEnergyLineStarts.add(await page.locator('[data-energy-line="true"]').getAttribute("x1"));
    observedEnergyLineEnds.add(await page.locator('[data-energy-line="true"]').getAttribute("x2"));
    observedEnergyLabelXs.add(await page.locator('[data-energy-label="true"]').getAttribute("x"));
    const potentialLabel = page.locator('[data-potential-label="true"]');
    assertClose(Number(await potentialLabel.getAttribute("x")), xToView(POTENTIAL_LABEL_XI), 0.002, `n = ${n} fixed potential-label x`);
    assertClose(
      Number(await potentialLabel.getAttribute("y")),
      yToView(POTENTIAL_LABEL_Y) - POTENTIAL_LABEL_HEIGHT / 2,
      0.002,
      `n = ${n} fixed potential-label y`
    );
    await assertEnergyGeometry(
      page,
      n,
      expectedLineLeftX,
      expectedLineRightX,
      expectedLabelX,
      expectedLeftMarkerX,
      expectedRightMarkerX,
      expectedEnergyY
    );
  }

  assert.equal(curvePaths.size, STATE_COUNT, `Every state should produce distinct ${mode} geometry`);
  assert.equal(observedMetadataColors.size, STATE_COUNT, `Every ${mode} state should expose a unique color token`);
  assert.equal(observedCurvePaints.size, STATE_COUNT, `Every ${mode} state should render with a unique curve color`);
  assert.equal(observedEnergyLineStarts.size, 1, "Every state must retain exactly the same energy-line x1");
  assert.equal(observedEnergyLineEnds.size, 1, "Every state must retain exactly the same energy-line x2");
  assert.equal(observedEnergyLabelXs.size, 1, "The retained energy-label x position must stay fixed");
}

async function assertModeSwitch(page, initial, mode, expectedN) {
  const config = MODES[mode];
  const stage = page.locator("#oscillator-stage");
  const svg = page.locator('svg[data-plot-svg="true"]');
  const curve = page.locator('[data-state-curve-path="true"]');
  const before = {
    stateN: await stage.getAttribute("data-state-n"),
    energyY: await page.locator('[data-energy-line="true"]').getAttribute("y1"),
    leftTurningX: await page.locator('[data-turning-marker="left"]').getAttribute("cx"),
    potentialPath: await page.locator('[data-potential-path="true"]').getAttribute("d")
  };
  assert.equal(before.stateN, String(expectedN));

  await page.locator(`[data-plot-mode-control="${mode}"]`).click();
  await waitForMode(page, mode);
  await assertModeControls(page, mode);

  assert.equal(await stage.getAttribute("data-state-n"), String(expectedN), "Mode switching must retain n");
  assert.equal(await page.locator('[data-energy-state][aria-current="true"]').getAttribute("data-n"), String(expectedN));
  assert.equal(await svg.getAttribute("data-plot-mode"), mode);
  assert.equal(await curve.getAttribute("data-curve-mode"), mode);
  assert.equal(await page.locator(config.selector).count(), 1);
  assert.equal(await page.locator('[data-state-curve-path="true"][data-smoke-curve-retained="true"]').count(), 1);
  assert.equal(await page.locator('svg[data-plot-svg="true"][data-smoke-retained="true"]').count(), 1);
  assert.equal(await page.locator('[data-energy-line="true"]').getAttribute("y1"), before.energyY);
  assert.equal(await page.locator('[data-turning-marker="left"]').getAttribute("cx"), before.leftTurningX);
  assert.equal(await page.locator('[data-potential-path="true"]').getAttribute("d"), before.potentialPath);
  assert.equal(before.potentialPath, initial.potentialPath);
  assert.equal((await page.locator("#state-formula-label").textContent())?.trim(), config.label);
  assert.equal(await page.locator("#state-formula-math annotation").textContent(), config.tex);
  assert.doesNotMatch(
    (await page.locator("#state-formula-math annotation").textContent()) ?? "",
    new RegExp(`\\\\psi_(?:\\{${expectedN}\\}|${expectedN})(?!\\d)`)
  );
  assert.equal(await stage.getAttribute("aria-label"), `Harmonic oscillator potential and selected ${config.curveName}`);
  assert.equal(await svg.getAttribute("aria-label"), `Oscillator ${config.curveName} n = ${expectedN}`);
}

async function assertModeControls(page, selectedMode) {
  const controls = page.locator('[data-plot-mode-control]');
  assert.equal(await controls.count(), 2);
  assert.deepEqual(
    await controls.evaluateAll((buttons) =>
      buttons.map((button) => ({
        tag: button.tagName,
        type: button.getAttribute("type"),
        mode: button.getAttribute("data-plot-mode-control"),
        pressed: button.getAttribute("aria-pressed"),
        ariaLabel: button.getAttribute("aria-label")
      }))
    ),
    [
      {
        tag: "BUTTON",
        type: "button",
        mode: "eigenstate",
        pressed: String(selectedMode === "eigenstate"),
        ariaLabel: "Plot eigenstate psi n"
      },
      {
        tag: "BUTTON",
        type: "button",
        mode: "probabilityDensity",
        pressed: String(selectedMode === "probabilityDensity"),
        ariaLabel: "Plot probability density absolute psi n squared"
      }
    ]
  );
  assert.equal(await page.locator('[data-plot-mode-control][aria-pressed="true"]').count(), 1);
  assert.equal(
    await page.locator('[data-plot-mode-control][aria-pressed="true"]').getAttribute("data-plot-mode-control"),
    selectedMode
  );
  assert.deepEqual(
    await page.locator('[data-plot-mode-math] annotation[encoding="application/x-tex"]').allTextContents(),
    ["\\psi_n", "\\left|\\psi_n\\right|^2"]
  );
  assert.equal(await page.locator('[data-plot-mode-math] .katex').count(), 2);
}

async function assertEnergyGeometry(
  page,
  n,
  expectedLineLeftX,
  expectedLineRightX,
  expectedLabelX,
  expectedLeftMarkerX,
  expectedRightMarkerX,
  expectedEnergyY
) {
  const energyLine = page.locator('[data-energy-line="true"]');
  const energyLabel = page.locator('[data-energy-label="true"]');
  const leftMarker = page.locator('[data-turning-marker="left"]');
  const rightMarker = page.locator('[data-turning-marker="right"]');

  assertClose(Number(await energyLine.getAttribute("x1")), expectedLineLeftX, 0.002, `n = ${n} fixed energy left endpoint`);
  assertClose(Number(await energyLine.getAttribute("x2")), expectedLineRightX, 0.002, `n = ${n} fixed energy right endpoint`);
  assertClose(Number(await energyLine.getAttribute("y1")), expectedEnergyY, 0.002, `n = ${n} energy line y1`);
  assertClose(Number(await energyLine.getAttribute("y2")), expectedEnergyY, 0.002, `n = ${n} energy line y2`);
  assert.equal(
    await energyLabel.locator('annotation[encoding="application/x-tex"]').textContent(),
    "E",
    `n = ${n} energy label TeX`
  );
  assertClose(Number(await energyLabel.getAttribute("x")), expectedLabelX, 0.002, `n = ${n} energy label x`);
  assertClose(
    Number(await energyLabel.getAttribute("y")) + ENERGY_LABEL_HEIGHT / 2,
    expectedEnergyY,
    0.002,
    `n = ${n} energy label vertical center`
  );
  assert.equal(Number(await energyLabel.getAttribute("width")), ENERGY_LABEL_WIDTH, `n = ${n} energy label width`);
  assert.equal(Number(await energyLabel.getAttribute("height")), ENERGY_LABEL_HEIGHT, `n = ${n} energy label height`);
  for (const [locator, expectedX, label] of [
    [leftMarker, expectedLeftMarkerX, "left marker"],
    [rightMarker, expectedRightMarkerX, "right marker"]
  ]) {
    assertClose(Number(await locator.getAttribute("cx")), expectedX, 0.002, `n = ${n} ${label} x`);
    assertClose(Number(await locator.getAttribute("cy")), expectedEnergyY, 0.002, `n = ${n} ${label} y`);
    assert.equal(Number(await locator.getAttribute("r")), TURNING_MARKER_RADIUS, `n = ${n} ${label} radius`);
  }
  assert.ok(expectedLineLeftX <= expectedLeftMarkerX, `n = ${n} left turning marker must lie within the fixed energy line`);
  assert.ok(expectedLineRightX >= expectedRightMarkerX, `n = ${n} right turning marker must lie within the fixed energy line`);
  assert.ok(expectedLabelX > expectedLineRightX, `n = ${n} energy label must be right of the fixed energy line`);
  assert.ok(expectedLabelX < PLOT.right, `n = ${n} energy label must remain within the plot`);
  if (n === STATE_COUNT - 1) {
    assert.ok(
      Number(await energyLabel.getAttribute("y")) - PLOT.top >= 19,
      `n = ${n} energy label must retain at least 19 view units of top clearance`
    );
  }
}

async function assertPlotHasNoRemovedDecorations(page) {
  const svg = page.locator('svg[data-plot-svg="true"]');
  const removedSelectors = [
    "text",
    "[data-plot-tick]",
    ".plot-tick",
    ".plot-tick-label",
    "[data-plot-grid]",
    ".plot-grid-line",
    "[data-forbidden-region]",
    ".forbidden-region",
    "[data-wavefunction-path]",
    ".wavefunction-path",
    "[data-wavefunction-tail]",
    ".wavefunction-tail-path",
    "[data-turning-line]",
    ".turning-line"
  ];

  for (const selector of removedSelectors) {
    assert.equal(
      await svg.locator(selector).count(),
      0,
      `The redesigned plot must not contain ${selector}`
    );
  }
  assert.equal(await svg.locator("foreignObject:visible").count(), 2, "The plot must expose exactly two visible math-label containers");
  assert.equal(await svg.locator('[data-plot-math-label]:visible').count(), 2, "Both KaTeX plot-label hosts must be visible");
  assert.equal(await svg.locator('[data-plot-math-label] .katex').count(), 2, "Both plot labels must be rendered by KaTeX");
  assert.deepEqual(
    await svg.locator('[data-plot-math-label] annotation[encoding="application/x-tex"]').allTextContents(),
    ["E", "V(x)"],
    "The only visible plot labels must be E and V(x)"
  );
}

async function assertStateColorMetadata(page, n, expectedColor) {
  const metadata = await page.evaluate(() => {
    const entries = [
      ["app", "#app-shell"],
      ["host", "#oscillator-stage"],
      ["svg", 'svg[data-plot-svg="true"]'],
      ["ladderHost", "#energy-ladder"],
      ["ladderRoot", ".energy-ladder"]
    ];
    return Object.fromEntries(
      entries.map(([name, selector]) => {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLElement) && !(element instanceof SVGElement)) {
          throw new Error(`Missing state-color element ${selector}`);
        }
        return [
          name,
          {
            stateColor: element.getAttribute("data-state-color"),
            stateN: element.getAttribute("data-state-n"),
            customProperty: element.style.getPropertyValue("--state-color").trim()
          }
        ];
      })
    );
  });

  for (const [name, values] of Object.entries(metadata)) {
    assert.equal(values.stateColor, expectedColor, `n = ${n} ${name} data-state-color`);
    assert.equal(values.customProperty, expectedColor, `n = ${n} ${name} --state-color`);
  }
  assert.equal(metadata.app.stateN, String(n), `n = ${n} app data-state-n`);
  assert.equal(metadata.host.stateN, String(n), `n = ${n} plot host data-state-n`);
  assert.equal(metadata.ladderHost.stateN, String(n), `n = ${n} ladder host data-state-n`);
}

async function computedPlotPaint(page, expectedColor) {
  return page.evaluate((color) => {
    const required = (selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        throw new Error(`Missing plot paint element ${selector}`);
      }
      return element;
    };
    const probe = document.createElement("span");
    probe.style.color = color;
    probe.hidden = true;
    document.body.append(probe);
    const expectedState = getComputedStyle(probe).color;
    probe.remove();

    return {
      expectedState,
      potential: getComputedStyle(required('[data-potential-path="true"]')).stroke,
      curve: getComputedStyle(required('[data-state-curve-path="true"]')).stroke,
      curveStrokeWidth: getComputedStyle(required('[data-state-curve-path="true"]')).strokeWidth,
      energy: getComputedStyle(required('[data-energy-line="true"]')).stroke,
      energyLabel: getComputedStyle(required('[data-plot-math-label="energy"]')).color,
      potentialLabel: getComputedStyle(required('[data-plot-math-label="potential"]')).color,
      markers: [
        getComputedStyle(required('[data-turning-marker="left"]')).fill,
        getComputedStyle(required('[data-turning-marker="right"]')).fill
      ]
    };
  }, expectedColor);
}

async function assertPointerAndKeyboardSelection(page) {
  const stateThree = page.locator('[data-energy-state][data-n="3"]');
  await stateThree.click();
  await waitForState(page, 3);
  await assertFocusedState(page, 3);

  await stateThree.press("ArrowUp");
  await waitForState(page, 4);
  await assertFocusedState(page, 4);

  await page.locator('[data-energy-state][data-n="4"]').press("ArrowDown");
  await waitForState(page, 3);
  await assertFocusedState(page, 3);

  await stateThree.press("Home");
  await waitForState(page, 15);
  await assertFocusedState(page, 15);

  await page.locator('[data-energy-state][data-n="15"]').press("End");
  await waitForState(page, 0);
  await assertFocusedState(page, 0);
}

async function assertUiVisibility(page) {
  const shell = page.locator("#app-shell");
  const stage = page.locator("#oscillator-stage");
  const toggle = page.locator("#ui-visibility-toggle");
  await page.locator('[data-plot-mode-control="probabilityDensity"]').click();
  await waitForMode(page, "probabilityDensity");
  const initialMode = await stage.getAttribute("data-plot-mode");
  const initialPath = await page.locator('[data-state-curve-path="true"]').getAttribute("d");
  const initialState = await stage.getAttribute("data-state-n");
  const toggleBounds = await toggle.boundingBox();
  assert.ok(toggleBounds);
  assert.ok(toggleBounds.width >= 44 && toggleBounds.height >= 44);
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.equal(await toggle.getAttribute("aria-label"), "Hide interface");

  await page.keyboard.press("h");
  await waitForUiHidden(page, true);
  assert.equal(await page.locator("html").getAttribute("data-ui-hidden"), "true");
  assert.equal(await page.locator(".ui-chrome:visible").count(), 0);
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(await toggle.getAttribute("aria-label"), "Show interface");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "ui-visibility-toggle");
  assert.equal(await stage.getAttribute("data-state-n"), initialState);
  assert.equal(await stage.getAttribute("data-plot-mode"), initialMode);
  assert.equal(await page.locator('[data-state-curve-path="true"]').getAttribute("d"), initialPath);
  assert.equal(await toggle.isVisible(), true, "The compact restore control must remain visible");

  await page.keyboard.press("H");
  await waitForUiHidden(page, false);
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator('[data-energy-state]').count(), STATE_COUNT);

  await toggle.click();
  await waitForUiHidden(page, true);
  assert.equal(await toggle.isVisible(), true);
  await toggle.click();
  await waitForUiHidden(page, false);
  assert.equal(await shell.getAttribute("data-ui-hidden"), "false");
  assert.equal(await stage.getAttribute("data-state-n"), initialState);
  assert.equal(await page.locator('svg[data-smoke-retained="true"]').count(), 1);

  await page.locator('[data-plot-mode-control="eigenstate"]').click();
  await waitForMode(page, "eigenstate");
}

async function assertDesktopLayoutMatrix(page) {
  for (const viewport of DESKTOP_VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => scrollTo(0, 0));
    let baseline;

    for (const mode of ["eigenstate", "probabilityDensity"]) {
      for (const n of [0, STATE_COUNT - 1]) {
        await selectModeAndState(page, mode, n);
        const layout = await captureDesktopLayout(page);
        const label = `${viewport.width}x${viewport.height}, ${mode}, n = ${n}`;

        assert.equal(layout.viewport.width, viewport.width, `${label} viewport width`);
        assert.equal(layout.viewport.height, viewport.height, `${label} viewport height`);
        assertRectMatchesViewport(layout.panel, viewport, `${label} oscillator panel`);
        assert.equal(layout.ladderPosition, "absolute", `${label} ladder must remain an overlay`);
        assert.ok(layout.ladder.left >= -1 && layout.ladder.top >= -1, `${label} ladder starts inside viewport`);
        assert.ok(layout.ladder.right <= viewport.width + 1, `${label} ladder remains inside viewport`);
        assert.ok(layout.ladder.bottom <= viewport.height + 1, `${label} ladder remains inside viewport height`);
        assert.ok(
          layout.ladder.right > layout.stage.left + 24,
          `${label} ladder overlays instead of reserving a plot column`
        );
        assert.ok(layout.stage.width >= viewport.width * 0.65, `${label} plot stage dominates horizontally`);
        assert.ok(layout.stage.height >= viewport.height * 0.58, `${label} plot stage dominates vertically`);
        assertClose(layout.stage.centerX, viewport.width / 2, 4, `${label} stage horizontal center`);
        assertClose(layout.plot.centerX, viewport.width / 2, 4, `${label} SVG horizontal center`);
        assert.ok(layout.formulaCard.left >= -1, `${label} formula card left edge`);
        assert.ok(layout.formulaCard.right <= viewport.width + 1, `${label} formula card right edge`);
        assertClose(layout.formulaCard.centerX, viewport.width / 2, 3, `${label} formula card center`);
        assert.ok(layout.formulaCard.top >= 8, `${label} formula card top clearance`);
        assert.ok(layout.formulaCard.bottom <= layout.stage.top + 16, `${label} formula card clears plot`);
        assert.ok(layout.modeControl.left >= layout.formulaCard.left - 1, `${label} mode control left`);
        assert.ok(layout.modeControl.right <= layout.formulaCard.right + 1, `${label} mode control right`);
        assert.ok(layout.probabilityCard.right <= viewport.width - 8, `${label} probability card right clearance`);
        assert.ok(layout.probabilityCard.bottom <= viewport.height - 8, `${label} probability card bottom clearance`);
        assert.ok(layout.probabilityCard.left >= 0 && layout.probabilityCard.top >= 0, `${label} probability card visible`);
        assert.ok(layout.toggle.right <= viewport.width - 8, `${label} clean-view toggle right clearance`);
        assert.ok(layout.toggle.top >= 8, `${label} clean-view toggle top clearance`);
        assert.ok(layout.toggle.width >= 44 && layout.toggle.height >= 44, `${label} clean-view target size`);
        assert.ok(layout.formulaCard.right + 4 <= layout.toggle.left, `${label} formula card clears clean-view toggle`);
        assert.ok(layout.scrollWidth <= viewport.width, `${label} has no horizontal document scroll`);
        assert.ok(layout.scrollHeight <= viewport.height, `${label} has no vertical document scroll`);
        assert.equal(layout.curve.strokeWidth, "5.1px", `${label} curve stroke width`);
        assert.equal(layout.curve.vectorEffect, "non-scaling-stroke", `${label} curve uses non-scaling stroke`);

        if (!baseline) {
          baseline = layout;
        } else {
          for (const key of ["stage", "plot", "ladder", "probabilityCard", "toggle"]) {
            assertStableRect(layout[key], baseline[key], 1, `${label} ${key} baseline geometry`);
          }
          assertClose(
            layout.formulaCard.centerX,
            baseline.formulaCard.centerX,
            1,
            `${label} formula baseline center`
          );
          assertClose(layout.formulaCard.top, baseline.formulaCard.top, 1, `${label} formula baseline top`);
          assertClose(layout.formulaCard.height, baseline.formulaCard.height, 2, `${label} formula baseline height`);
        }
      }
    }
  }
}

async function captureDesktopLayout(page) {
  return page.evaluate(() => {
    const requiredRect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        throw new Error(`Missing desktop layout element ${selector}`);
      }
      return rect(element.getBoundingClientRect());
    };
    const ladderElement = document.querySelector(".ladder-panel");
    const curve = document.querySelector('[data-state-curve-path="true"]');
    if (!ladderElement || !curve) {
      throw new Error("Missing retained desktop layout elements");
    }
    const curveStyle = getComputedStyle(curve);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      panel: requiredRect(".oscillator-panel"),
      stage: requiredRect("#oscillator-stage"),
      plot: requiredRect('svg[data-plot-svg="true"]'),
      ladder: requiredRect(".ladder-panel"),
      formulaCard: requiredRect("#formula-card"),
      modeControl: requiredRect("#plot-mode-control"),
      probabilityCard: requiredRect("#probability-card"),
      toggle: requiredRect("#ui-visibility-toggle"),
      ladderPosition: getComputedStyle(ladderElement).position,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      scrollHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
      curve: {
        strokeWidth: curveStyle.strokeWidth,
        vectorEffect: curveStyle.vectorEffect
      }
    };

    function rect(bounds) {
      return {
        left: bounds.left,
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
        centerX: bounds.left + bounds.width / 2
      };
    }
  });
}

async function assertMobileLayoutMatrix(page) {
  for (const viewport of MOBILE_VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await selectModeAndState(page, "eigenstate", 0);
    await page.evaluate(() => scrollTo(0, 0));

    if (viewport.width === 320) {
      const probability = await page.locator("#probability-card").boundingBox();
      assert.ok(probability, `${viewport.label} initial probability card is visible`);
      assert.ok(probability.x >= -1 && probability.x + probability.width <= viewport.width + 1, `${viewport.label} probability card horizontal bounds`);
      assert.ok(probability.y >= -1 && probability.y + probability.height <= viewport.height + 1, `${viewport.label} initial probability card fits the viewport`);
    }

    for (const mode of ["eigenstate", "probabilityDensity"]) {
      for (const n of [0, STATE_COUNT - 1]) {
        await selectModeAndState(page, mode, n);
        await page.evaluate(() => scrollTo(0, 0));
        await assertMobileComposition(page, viewport, mode, n);
        await assertMobileSelectionNavigation(page, viewport, n);
      }
    }

    await assertCleanViewViewport(page, viewport);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await selectModeAndState(page, "eigenstate", 0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: new URL("browser-smoke-mobile.png", artifactDir).pathname,
    fullPage: true
  });
}

async function assertMobileComposition(page, viewport, mode, n) {
  const responsive = await page.evaluate(() => {
    const required = (selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        throw new Error(`Missing mobile layout element ${selector}`);
      }
      return element;
    };
    const panelElement = required(".oscillator-panel");
    const ladderElement = required(".ladder-panel");
    const formulaCardElement = required("#formula-card");
    const controlsElement = required(".energy-ladder__controls");
    const scaleElement = required(".energy-ladder__scale");
    const curveElement = required('[data-state-curve-path="true"]');
    const panel = rect(panelElement.getBoundingClientRect());
    const ladder = rect(ladderElement.getBoundingClientRect());
    const formulaCard = rect(formulaCardElement.getBoundingClientRect());
    const stage = rect(required("#oscillator-stage").getBoundingClientRect());
    const plot = rect(required('svg[data-plot-svg="true"]').getBoundingClientRect());
    const probabilityCard = rect(required("#probability-card").getBoundingClientRect());
    const modeButtons = [...document.querySelectorAll('[data-plot-mode-control]')].map((element) => {
      const bounds = rect(element.getBoundingClientRect());
      return { ...bounds, fontSize: Number.parseFloat(getComputedStyle(element).fontSize) };
    });
    const formulae = ["#energy-math", "#state-formula-math", "#length-math"].map((selector) => {
      const host = required(selector);
      const katex = host.querySelector(".katex");
      if (!katex) {
        throw new Error(`Missing rendered formula ${selector}`);
      }
      return {
        selector,
        host: rect(host.getBoundingClientRect()),
        clientWidth: host.clientWidth,
        scrollWidth: host.scrollWidth,
        overflowX: getComputedStyle(host).overflowX,
        fontSize: Number.parseFloat(getComputedStyle(katex).fontSize)
      };
    });
    const stateButtons = [...document.querySelectorAll('[data-energy-state]')]
      .map((element) => ({
        n: Number(element.getAttribute("data-n")),
        ...rect(element.getBoundingClientRect())
      }))
      .sort((left, right) => left.n - right.n);
    const controls = rect(controlsElement.getBoundingClientRect());
    const curveStyle = getComputedStyle(curveElement);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      panel,
      ladder,
      stage,
      plot,
      formulaCard,
      probabilityCard,
      modeButtons,
      formulae,
      stateButtons,
      controls,
      orientation: required(".energy-ladder").getAttribute("aria-orientation"),
      controlsOverflowX: getComputedStyle(controlsElement).overflowX,
      scaleDisplay: getComputedStyle(scaleElement).display,
      panelBeforeLadder: Boolean(
        panelElement.compareDocumentPosition(ladderElement) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      documentScrollHeight: document.documentElement.scrollHeight,
      bodyScrollHeight: document.body.scrollHeight,
      scrollY,
      curve: {
        strokeWidth: curveStyle.strokeWidth,
        vectorEffect: curveStyle.vectorEffect
      }
    };

    function rect(bounds) {
      return {
        left: bounds.left,
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
        centerX: bounds.left + bounds.width / 2
      };
    }
  });

  const label = `${viewport.label}, ${mode}, n = ${n}`;
  assert.equal(responsive.viewport.width, viewport.width, `${label} viewport width`);
  assert.equal(responsive.viewport.height, viewport.height, `${label} viewport height`);
  assert.equal(responsive.scrollY, 0, `${label} selection must not scroll the document`);
  assert.equal(responsive.panelBeforeLadder, true, `${label} plot precedes ladder in reading order`);
  assert.ok(responsive.ladder.top >= responsive.panel.bottom - 2, `${label} ladder stacks below plot`);
  assert.equal(responsive.orientation, "horizontal", `${label} ladder semantics are horizontal`);
  assert.equal(responsive.scaleDisplay, "none", `${label} vertical ladder scale is hidden`);
  assert.equal(responsive.controlsOverflowX, "auto", `${label} ladder uses internal horizontal scrolling`);
  assert.equal(responsive.stateButtons.length, STATE_COUNT, `${label} exposes all states`);
  for (let index = 1; index < responsive.stateButtons.length; index += 1) {
    const previous = responsive.stateButtons[index - 1];
    const current = responsive.stateButtons[index];
    assert.ok(
      previous.right <= current.left + 0.5,
      `${label} n = ${previous.n} and n = ${current.n} must not overlap left-to-right`
    );
  }
  assert.equal(responsive.stateButtons[0]?.n, 0, `${label} visual ladder begins at n = 0`);
  assert.equal(responsive.stateButtons.at(-1)?.n, 15, `${label} visual ladder ends at n = 15`);
  assert.equal(responsive.modeButtons.length, 2, `${label} has two plot-mode buttons`);
  for (const button of responsive.modeButtons) {
    assert.ok(button.width >= 44 && button.height >= 44, `${label} mode target is at least 44 by 44 pixels`);
    assert.ok(button.left >= responsive.formulaCard.left - 1, `${label} mode target clears left formula edge`);
    assert.ok(button.right <= responsive.formulaCard.right + 1, `${label} mode target clears right formula edge`);
  }
  for (const formula of responsive.formulae) {
    assert.ok(formula.fontSize >= 11, `${label} ${formula.selector} remains at least 11px`);
    assert.ok(formula.host.left >= responsive.formulaCard.left - 1, `${label} ${formula.selector} host left edge`);
    assert.ok(formula.host.right <= responsive.formulaCard.right + 1, `${label} ${formula.selector} host right edge`);
    assert.equal(formula.overflowX, "auto", `${label} ${formula.selector} supports internal overflow`);
    assert.ok(formula.scrollWidth >= formula.clientWidth, `${label} ${formula.selector} has valid scroll geometry`);
  }
  assert.ok(responsive.formulaCard.left >= -1, `${label} formula card left edge`);
  assert.ok(responsive.formulaCard.right <= viewport.width + 1, `${label} formula card right edge`);
  assert.ok(responsive.formulaCard.top >= -1, `${label} formula card top edge`);
  assert.ok(responsive.stage.width >= viewport.width * 0.88, `${label} plot stage uses mobile width`);
  assert.ok(responsive.stage.height >= 120, `${label} plot stage remains usable vertically`);
  assert.ok(responsive.plot.width >= viewport.width * 0.88, `${label} retained SVG remains usable`);
  assert.ok(responsive.plot.height >= 120, `${label} retained SVG has useful height`);
  assert.ok(responsive.probabilityCard.left >= -1, `${label} probability card left edge`);
  assert.ok(responsive.probabilityCard.right <= viewport.width + 1, `${label} probability card right edge`);
  assert.ok(responsive.probabilityCard.top >= -1, `${label} probability card remains visible in plot panel`);
  assert.ok(responsive.probabilityCard.bottom <= responsive.panel.bottom + 1, `${label} probability card remains in plot panel`);
  assert.ok(responsive.documentScrollWidth <= viewport.width + 1, `${label} document has no horizontal overflow`);
  assert.ok(responsive.bodyScrollWidth <= viewport.width + 1, `${label} body has no horizontal overflow`);
  const expectedCompactHeight = Math.max(viewport.height, responsive.panel.height + responsive.ladder.height);
  assert.ok(
    Math.max(responsive.documentScrollHeight, responsive.bodyScrollHeight) <= expectedCompactHeight + 3,
    `${label} page remains compact`
  );
  assert.equal(responsive.curve.strokeWidth, "5.1px", `${label} curve stroke width`);
  assert.equal(responsive.curve.vectorEffect, "non-scaling-stroke", `${label} curve uses non-scaling stroke`);
}

async function assertMobileSelectionNavigation(page, viewport, startingN) {
  const startingButton = page.locator(`[data-energy-state][data-n="${startingN}"]`);
  await assertSelectedVisibleInScroller(page, viewport.label, startingN);
  const pageScrollBefore = await page.evaluate(() => scrollY);

  if (startingN === 0) {
    await startingButton.press("ArrowRight");
    await waitForState(page, 1);
    await assertSelectedVisibleInScroller(page, viewport.label, 1);
    await page.locator('[data-energy-state][data-n="1"]').press("ArrowLeft");
    await waitForState(page, 0);
  } else {
    await startingButton.press("ArrowLeft");
    await waitForState(page, startingN - 1);
    await assertSelectedVisibleInScroller(page, viewport.label, startingN - 1);
    await page.locator(`[data-energy-state][data-n="${startingN - 1}"]`).press("ArrowRight");
    await waitForState(page, startingN);
  }

  await assertSelectedVisibleInScroller(page, viewport.label, startingN);
  assert.equal(
    await page.evaluate(() => scrollY),
    pageScrollBefore,
    `${viewport.label} ArrowLeft/ArrowRight must not scroll the document`
  );
  await page.evaluate(() => scrollTo(0, 0));
}

async function assertSelectedVisibleInScroller(page, viewportLabel, n) {
  const geometry = await page.evaluate(() => {
    const controls = document.querySelector(".energy-ladder__controls")?.getBoundingClientRect();
    const selected = document.querySelector('[data-energy-state][aria-current="true"]')?.getBoundingClientRect();
    if (!controls || !selected) {
      return null;
    }
    return {
      controls: { left: controls.left, right: controls.right },
      selected: { left: selected.left, right: selected.right }
    };
  });
  assert.ok(geometry, `${viewportLabel} selected n = ${n} geometry exists`);
  assert.ok(
    geometry.selected.left >= geometry.controls.left - 1 &&
      geometry.selected.right <= geometry.controls.right + 1,
    `${viewportLabel} selected n = ${n} must be visible inside the horizontal ladder`
  );
}

async function assertCleanViewViewport(page, viewport) {
  await page.evaluate(() => scrollTo(0, 0));
  await page.keyboard.press("h");
  await waitForUiHidden(page, true);
  const clean = await page.evaluate(() => {
    const shell = document.querySelector("#app-shell")?.getBoundingClientRect();
    const panel = document.querySelector(".oscillator-panel")?.getBoundingClientRect();
    const stage = document.querySelector("#oscillator-stage")?.getBoundingClientRect();
    if (!shell || !panel || !stage) {
      return null;
    }
    return {
      viewport: { width: innerWidth, height: innerHeight },
      shell: { left: shell.left, top: shell.top, width: shell.width, height: shell.height },
      panel: { left: panel.left, top: panel.top, width: panel.width, height: panel.height },
      stage: { left: stage.left, top: stage.top, right: stage.right, bottom: stage.bottom },
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      scrollHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
      scrollY,
      chromeVisible: [...document.querySelectorAll(".ui-chrome")].some(
        (element) => getComputedStyle(element).display !== "none"
      )
    };
  });
  assert.ok(clean, `${viewport.label} clean-view geometry exists`);
  assertRectMatchesViewport(clean.shell, viewport, `${viewport.label} clean-view shell`);
  assertRectMatchesViewport(clean.panel, viewport, `${viewport.label} clean-view panel`);
  assert.ok(clean.stage.left >= 15 && clean.stage.top >= 15, `${viewport.label} clean-view stage inset starts inside viewport`);
  assert.ok(clean.stage.right <= viewport.width - 15 && clean.stage.bottom <= viewport.height - 15, `${viewport.label} clean-view stage inset ends inside viewport`);
  assert.equal(clean.scrollWidth, viewport.width, `${viewport.label} clean view width exactly matches viewport`);
  assert.equal(clean.scrollHeight, viewport.height, `${viewport.label} clean view height exactly matches viewport`);
  assert.equal(clean.scrollY, 0, `${viewport.label} clean view resets document scroll`);
  assert.equal(clean.chromeVisible, false, `${viewport.label} clean view hides all UI chrome`);
  assert.equal(await page.locator("#ui-visibility-toggle").isVisible(), true, `${viewport.label} restore control stays visible`);

  await page.keyboard.press("H");
  await waitForUiHidden(page, false);
}

async function selectModeAndState(page, mode, n) {
  if ((await page.locator("#oscillator-stage").getAttribute("data-plot-mode")) !== mode) {
    await page.locator(`[data-plot-mode-control="${mode}"]`).click();
    await waitForMode(page, mode);
  }
  if ((await page.locator("#oscillator-stage").getAttribute("data-state-n")) !== String(n)) {
    await page.locator(`[data-energy-state][data-n="${n}"]`).click();
    await waitForState(page, n);
  }
  await waitForMode(page, mode);
  await assertModeControls(page, mode);
}

function assertRectMatchesViewport(rect, viewport, label) {
  assertClose(rect.left, 0, 1, `${label} left`);
  assertClose(rect.top, 0, 1, `${label} top`);
  assertClose(rect.width, viewport.width, 2, `${label} width`);
  assertClose(rect.height, viewport.height, 2, `${label} height`);
}

function assertStableRect(actual, expected, tolerance, label) {
  for (const key of ["left", "top", "right", "bottom", "width", "height", "centerX"]) {
    assertClose(actual[key], expected[key], tolerance, `${label} ${key}`);
  }
}

async function waitForState(page, n) {
  await page.waitForFunction(
    ({ expectedN, expectedProbability }) => {
      const stage = document.querySelector("#oscillator-stage");
      const probability = document.querySelector("#probability-value");
      return (
        stage?.getAttribute("data-state-n") === String(expectedN) &&
        probability?.getAttribute("data-probability") === expectedProbability.toFixed(12)
      );
    },
    { expectedN: n, expectedProbability: EXPECTED_PROBABILITIES[n] }
  );
}

async function waitForMode(page, mode) {
  await page.waitForFunction(
    (expectedMode) => {
      const stage = document.querySelector("#oscillator-stage");
      const curve = document.querySelector('[data-state-curve-path="true"]');
      const control = document.querySelector(`[data-plot-mode-control="${expectedMode}"]`);
      return (
        stage?.getAttribute("data-plot-mode") === expectedMode &&
        curve?.getAttribute("data-curve-mode") === expectedMode &&
        control?.getAttribute("aria-pressed") === "true"
      );
    },
    mode
  );
}

async function waitForUiHidden(page, hidden) {
  await page.waitForFunction(
    (expected) => document.querySelector("#app-shell")?.getAttribute("data-ui-hidden") === String(expected),
    hidden
  );
}

async function assertFocusedState(page, n) {
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("data-n")),
    String(n),
    `Keyboard focus did not follow state n = ${n}`
  );
  assert.equal(
    await page.locator(`[data-energy-state][data-n="${n}"]`).getAttribute("aria-current"),
    "true"
  );
}

function assertValidPath(path, expectedPoints, label) {
  assert.ok(path, `${label} path is missing`);
  assert.doesNotMatch(path, /NaN|Infinity|undefined/, `${label} path contains a non-finite value`);
  const number = "-?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?";
  const matcher = new RegExp(`[ML](${number}),(${number})`, "gi");
  const coordinates = [...path.matchAll(matcher)].map((match) => ({
    x: Number(match[1]),
    y: Number(match[2])
  }));
  assert.equal(coordinates.length, expectedPoints, `${label} path sample count`);
  assert.equal(coordinates.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)), true);
  return coordinates;
}

function normalizedPhi(n, xi) {
  let previous = Math.PI ** -0.25 * Math.exp(-0.5 * xi * xi);
  if (n === 0) {
    return previous;
  }
  let current = Math.SQRT2 * xi * previous;
  for (let level = 1; level < n; level += 1) {
    const next =
      Math.sqrt(2 / (level + 1)) * xi * current -
      Math.sqrt(level / (level + 1)) * previous;
    previous = current;
    current = next;
  }
  return current;
}

function xToView(xi) {
  return PLOT.left + ((xi - PLOT.xMin) / (PLOT.xMax - PLOT.xMin)) * (PLOT.right - PLOT.left);
}

function yToView(value) {
  return PLOT.top + ((PLOT.yMax - value) / (PLOT.yMax - PLOT.yMin)) * (PLOT.bottom - PLOT.top);
}

function assertClose(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), `${label} is not finite: ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} +/- ${tolerance}, received ${actual}`
  );
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Preview server exited with code ${child.exitCode}.`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // The preview server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function waitForExit(child) {
  if (child.exitCode !== null) {
    return;
  }
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 2_000))
  ]);
}
