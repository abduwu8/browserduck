/**
 * Turn detected hardware signals into short factual lines.
 * hardwareDetector.js collects the values. This file only states them.
 */

const GENERIC_RENDERER =
  /^(webkit|webkit webgl|mozilla|gecko|google inc\.?|chromium|mesa offscreen|unknown|experimental webgl)$/i;

/**
 * @param {import('./hardwareDetector.js').HardwareProfile | null | undefined} hardware
 * @param {{ hideGpu?: boolean, hideRam?: boolean }} [options]
 * Brave never reports a graphics card, and its RAM figure is not the real amount, so those lines are left out.
 * @returns {string[]}
 */
export function narrateHardware(hardware, { hideGpu = false, hideRam = false } = {}) {
  if (!hardware || hardware.failed) {
    return ["couldn't finish reading this machine."];
  }

  const gpuLine = hideGpu || hardware.gpu?.skipped ? null : describeGpu(hardware.gpu);
  const ramLine = hideRam ? null : describeRam(hardware.cpu);

  return [gpuLine, describeCpu(hardware.cpu), ramLine, describeDisplay(hardware.display)].filter(
    (line) => line != null,
  );
}

/**
 * @param {import('./hardwareDetector.js').HardwareProfile['gpu']} gpu
 */
function describeGpu(gpu) {
  if (!gpu?.supported) return "no graphics card showed up.";

  const name = gpu.rendererName;
  if (!name || isGenericRenderer(name)) {
    return "no graphics card name showed up.";
  }

  return `you have a ${name}.`;
}

/**
 * @param {import('./hardwareDetector.js').HardwareProfile['cpu']} cpu
 */
function describeCpu(cpu) {
  const cores = cpu?.cores;
  if (cores == null) return "no cpu core count showed up.";
  const label = cores === 1 ? "core" : "cores";
  return `you have ${cores} cpu ${label}.`;
}

/**
 * @param {import('./hardwareDetector.js').HardwareProfile['cpu']} cpu
 */
function describeRam(cpu) {
  const ram = cpu?.ramGb;
  if (ram == null) return "no ram figure showed up.";
  return `you have ${formatGb(ram)} of ram.`;
}

/**
 * @param {import('./hardwareDetector.js').HardwareProfile['display']} display
 */
function describeDisplay(display) {
  if (!display?.width || !display?.height) return "no screen size showed up.";

  const res = `${display.width} × ${display.height}`;
  const ratio = formatRatio(display.devicePixelRatio);
  return `your screen is ${res} at ${ratio}, ${touchPhrase(display.maxTouchPoints)}.`;
}

function isGenericRenderer(name) {
  return GENERIC_RENDERER.test(name);
}

function formatGb(value) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded} gb`;
}

function formatRatio(dpr) {
  if (typeof dpr !== "number" || !Number.isFinite(dpr)) return "an unknown pixel ratio";
  const rounded = Math.round(dpr * 100) / 100;
  return `${rounded}×`;
}

function touchPhrase(points) {
  if (typeof points !== "number") return "touch support was not reported";
  if (points <= 0) return "with no touch points";
  if (points === 1) return "with 1 touch point";
  return `with ${points} touch points`;
}
