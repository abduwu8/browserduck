/**
 * Cookieless hardware signals available to a normal web page.
 * Nothing here is stored. Firefox and Safari omit deviceMemory; Chromium
 * quantizes it. hardwareConcurrency can be missing or pinned by privacy modes.
 *
 * @typedef {Object} HardwareProfile
 * @property {{ cores: number | null, ramGb: number | null }} cpu
 * @property {{ supported: boolean, context: 'webgl2' | 'webgl' | null, debugExtension: boolean, vendor: string | null, rendererRaw: string | null, rendererName: string | null, skipped: boolean }} gpu
 * @property {{ width: number | null, height: number | null, devicePixelRatio: number | null, maxTouchPoints: number | null }} display
 * @property {boolean} failed
 */

/**
 * Turn an ANGLE / Direct3D / Metal renderer string into a readable GPU name.
 * The original string is kept separately by detectGpu().
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
export function cleanRendererName(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let segment = pickRendererSegment(trimmed);
  segment = unwrapVulkan(segment);
  segment = segment.replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, "");
  segment = segment.replace(/^Mesa\s+/i, "");
  segment = segment.replace(
    /\s+(?:Direct3D\d*|OpenGL(?:\s*ES)?|Vulkan|Metal)\b.*$/i,
    "",
  );
  segment = segment.replace(/\/PCIe\/SSE2\b/gi, "");
  segment = segment.replace(/\((?:R|TM)\)/gi, "");
  segment = segment.replace(/[®™]/g, "");
  segment = segment.replace(/\s*\(0x[0-9a-f]+\)/gi, "");
  segment = segment.replace(/\s*\([A-Z]{2,5}\s+GT\d+\)\s*$/g, "");
  segment = segment.replace(/\b(NVIDIA|AMD|Intel|Apple|Qualcomm)\s+\1\b/gi, "$1");
  segment = segment.replace(/\s+/g, " ").trim();

  return segment || null;
}

/**
 * Brave does not reveal a graphics card, so the WebGL probe can be skipped
 * until navigator.brave.isBrave() confirms the browser.
 * @param {{ skipGpu?: boolean }} [options]
 * @returns {HardwareProfile}
 */
export function detectHardware({ skipGpu = false } = {}) {
  try {
    return {
      cpu: detectCpu(),
      gpu: skipGpu ? skippedGpu() : detectGpu(),
      display: detectDisplay(),
      failed: false,
    };
  } catch {
    return {
      cpu: { cores: null, ramGb: null },
      gpu: emptyGpu(),
      display: emptyDisplay(),
      failed: true,
    };
  }
}

function detectCpu() {
  const cores = navigator.hardwareConcurrency;
  const ram = navigator.deviceMemory;

  return {
    cores:
      typeof cores === "number" && Number.isFinite(cores) && cores > 0
        ? Math.round(cores)
        : null,
    ramGb:
      typeof ram === "number" && Number.isFinite(ram) && ram > 0 ? ram : null,
  };
}

function detectGpu() {
  const parent = document.body;
  let canvas = mountProbeCanvas(parent);

  try {
    const gl2 = canvas.getContext("webgl2");
    if (gl2) return readGpuContext(gl2, "webgl2", canvas);

    // Safari leaves the canvas unusable after a failed webgl2 request,
    // so the WebGL 1 fallback needs a fresh canvas.
    canvas.remove();
    canvas = mountProbeCanvas(parent);
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    return readGpuContext(gl, gl ? "webgl" : null, canvas);
  } catch {
    canvas.remove();
    return emptyGpu();
  }
}

function mountProbeCanvas(parent) {
  const canvas = createProbeCanvas();
  if (parent) parent.appendChild(canvas);
  return canvas;
}

function createProbeCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  canvas.hidden = true;
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

/**
 * @param {WebGL2RenderingContext | WebGLRenderingContext | null} gl
 * @param {'webgl2' | 'webgl' | null} context
 * @param {HTMLCanvasElement} canvas
 */
function readGpuContext(gl, context, canvas) {
  if (!gl) {
    canvas.remove();
    return emptyGpu();
  }

  try {
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = debug
      ? readGlString(gl, debug.UNMASKED_VENDOR_WEBGL)
      : readGlString(gl, gl.VENDOR);
    const rendererRaw = debug
      ? readGlString(gl, debug.UNMASKED_RENDERER_WEBGL)
      : readGlString(gl, gl.RENDERER);

    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();

    return {
      supported: true,
      context,
      debugExtension: Boolean(debug),
      vendor,
      rendererRaw,
      rendererName: cleanRendererName(rendererRaw),
      skipped: false,
    };
  } catch {
    return emptyGpu();
  } finally {
    canvas.remove();
  }
}

function detectDisplay() {
  const screen = window.screen;
  const ratio = window.devicePixelRatio;
  const touch = navigator.maxTouchPoints;

  return {
    width: typeof screen?.width === "number" ? screen.width : null,
    height: typeof screen?.height === "number" ? screen.height : null,
    devicePixelRatio: typeof ratio === "number" && Number.isFinite(ratio) ? ratio : null,
    maxTouchPoints: typeof touch === "number" && Number.isFinite(touch) ? touch : null,
  };
}

function readGlString(gl, param) {
  try {
    const value = gl.getParameter(param);
    return typeof value === "string" && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/**
 * ANGLE(...) packs vendor, renderer, and backend in top-level commas.
 * Nested parentheses (Vulkan device ids) must not split the renderer.
 * @param {string} raw
 */
function pickRendererSegment(raw) {
  const wrapped = raw.match(/^ANGLE\s*\((.*)\)\s*$/i);
  if (!wrapped) return raw;

  const parts = splitTopLevelCommas(wrapped[1]);
  if (parts.length === 0) return raw;

  let best = parts[0];
  let bestScore = -Infinity;
  parts.forEach((part, index) => {
    const score = scoreRendererSegment(part, index);
    if (score > bestScore) {
      best = part;
      bestScore = score;
    }
  });
  return best;
}

function scoreRendererSegment(part, index) {
  const text = part.toLowerCase();
  let score = Math.min(part.length, 120) / 120;
  if (index > 0) score += 0.25;
  if (
    /geforce|quadro|radeon|adreno|mali-|powervr|iris|uhd|apple m\d|arc|swiftshader|xclipse|immortalis|basic render/.test(
      text,
    )
  ) {
    score += 5;
  }
  if (/direct3d|opengl|vulkan|metal renderer/.test(text)) score += 0.5;
  if (/^(nvidia|amd|intel|apple|google|qualcomm|arm|imagination|microsoft)$/.test(text)) {
    score -= 4;
  }
  if (/^d3d\d+$/i.test(text) || /unspecified version/.test(text)) score -= 4;
  return score;
}

function unwrapVulkan(segment) {
  if (!/^Vulkan\b/i.test(segment)) return segment;
  const inner = firstParenGroup(segment);
  return inner || segment;
}

function splitTopLevelCommas(input) {
  const parts = [];
  let depth = 0;
  let current = "";

  for (const char of input) {
    if (char === "(") depth += 1;
    if (char === ")" && depth > 0) depth -= 1;
    if (char === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function firstParenGroup(input) {
  const start = input.indexOf("(");
  if (start === -1) return null;

  let depth = 0;
  for (let i = start; i < input.length; i += 1) {
    if (input[i] === "(") depth += 1;
    else if (input[i] === ")") {
      depth -= 1;
      if (depth === 0) return input.slice(start + 1, i).trim();
    }
  }
  return null;
}

function emptyGpu() {
  return {
    supported: false,
    context: null,
    debugExtension: false,
    vendor: null,
    rendererRaw: null,
    rendererName: null,
    skipped: false,
  };
}

function skippedGpu() {
  return {
    ...emptyGpu(),
    skipped: true,
  };
}

function emptyDisplay() {
  return {
    width: null,
    height: null,
    devicePixelRatio: null,
    maxTouchPoints: null,
  };
}
