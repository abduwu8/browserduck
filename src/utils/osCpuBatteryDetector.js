/**
 * Operating system, CPU tier, and live battery status.
 * Chromium can name the OS and report a battery. Firefox and Safari fall
 * back to the user-agent string and skip the battery sentence.
 * Nothing here is stored.
 *
 * @typedef {Object} OsCpuBatteryProfile
 * @property {string | null} os
 * @property {string | null} architecture "x86" or "arm"
 * @property {string | null} bitness "64" or "32"
 * @property {number | null} cores
 * @property {number | null} ram Coarse RAM floor in GB, when the browser reports one
 * @property {number | null} batteryLevel 0-100. Null in Brave, which always answers 100%.
 * @property {boolean | null} isCharging
 * @property {string | null} timeRemaining
 * @property {string | null} browser Set when the page can name the browser, currently "Brave"
 */

/** @type {Promise<OsCpuBatteryProfile> | null} */
let profilePromise = null;

/** @type {Promise<boolean> | null} */
let bravePromise = null;

/**
 * One read per page load. Resolves with an empty profile instead of rejecting.
 * @returns {Promise<OsCpuBatteryProfile>}
 */
export function detectOsCpuBattery() {
  if (!profilePromise) profilePromise = loadOsCpuBattery();
  return profilePromise;
}

/**
 * Spoken lines for the narrator list.
 * @returns {Promise<string[]>}
 */
export async function getOsCpuBatteryNarrative() {
  const profile = await detectOsCpuBattery();
  return narrateOsCpuBattery(profile);
}

/**
 * @param {OsCpuBatteryProfile | null | undefined} profile
 * @returns {string[]}
 */
export function narrateOsCpuBattery(profile) {
  if (!profile) return [];
  const lines = [];
  const browser = describeBrowser(profile);
  if (browser) lines.push(browser);
  const machine = describeMachine(profile);
  if (machine) lines.push(machine);
  const battery = describeBattery(profile);
  if (battery) lines.push(battery);
  return lines;
}

/**
 * Brave is the one browser this page can name for certain.
 * It exposes navigator.brave, and isBrave() resolves to true.
 * @returns {Promise<boolean>}
 */
export function detectBrave() {
  if (!bravePromise) bravePromise = readBrave();
  return bravePromise;
}

/** True when the Brave API is present, before isBrave() resolves. */
export function braveApiPresent() {
  return typeof navigator !== "undefined" && typeof navigator.brave?.isBrave === "function";
}

/**
 * Chromium client hints, with the user agent as a fallback for missing fields.
 * @param {{ platform?: string, platformVersion?: string, architecture?: string, bitness?: string }} values
 * @returns {{ os: string | null, architecture: string | null, bitness: string | null }}
 */
export function osFromClientHints(values = {}) {
  const platform = typeof values.platform === "string" ? values.platform.trim() : "";
  const version = typeof values.platformVersion === "string" ? values.platformVersion.trim() : "";
  const key = platform.toLowerCase();

  let os = null;
  if (key === "windows") os = windowsFromVersion(version);
  else if (key === "macos" || key === "mac os") os = macFromVersion(version);
  else if (key === "android") os = namedMajor(version, "Android");
  else if (key === "linux") os = "Linux";
  else if (key === "chrome os" || key === "chromeos") os = "ChromeOS";
  else if (key === "ios" || key === "iphone") os = namedMajor(version, "iOS");
  else if (key === "ipados") os = namedMajor(version, "iPadOS");
  else if (platform) os = platform;

  return {
    os,
    architecture: normalizeArch(values.architecture),
    bitness: normalizeBitness(values.bitness),
  };
}

/**
 * Firefox and Safari never offer userAgentData. The user-agent string cannot
 * tell Windows 11 from Windows 10, and it still says Intel on Apple silicon.
 * Safari and Firefox also freeze the Mac token at 10.15.7, so that version
 * is reported as macOS with no number. An iPad requesting the desktop site
 * looks like a Mac unless it also has touch points.
 * @param {string} userAgent
 * @param {string} [platformNav]
 * @param {number | null} [maxTouchPoints]
 * @returns {{ os: string | null, architecture: string | null, bitness: string | null }}
 */
export function osFromUserAgent(userAgent, platformNav = "", maxTouchPoints = null) {
  const ua = typeof userAgent === "string" ? userAgent : "";
  const platform = typeof platformNav === "string" ? platformNav : "";
  const blob = `${ua} ${platform}`;

  if (/iPhone|iPad|iPod/i.test(ua)) {
    const version = ua.match(/OS (\d+)[_.]\d+/i);
    const name = /iPad/i.test(ua) ? "iPadOS" : "iOS";
    return {
      os: version ? `${name} ${version[1]}` : name,
      architecture: "arm",
      bitness: "64",
    };
  }

  let os = null;
  let bitness = null;
  const mac = /Mac OS X|Macintosh|MacIntel/i.test(blob);

  if (/Android/i.test(ua)) {
    os = namedMajor(versionMatch(ua, /Android (\d+)/i), "Android");
  } else if (/CrOS/i.test(ua)) {
    os = "ChromeOS";
  } else if (/Windows/i.test(blob)) {
    os = windowsFromUserAgent(ua);
  } else if (mac) {
    os = macFromUserAgent(ua);
    bitness = "64";
    if (isIpadDesktop(maxTouchPoints)) {
      os = "iPadOS";
    }
  } else if (/Linux/i.test(blob)) {
    os = "Linux";
  }

  const arch = mac ? { architecture: null, bitness: null } : architectureFromBlob(blob);
  const ipad = mac && isIpadDesktop(maxTouchPoints);
  return {
    os,
    architecture: ipad ? "arm" : arch.architecture,
    bitness: bitness || arch.bitness,
  };
}

/**
 * Finite seconds become a short hours-and-minutes phrase.
 * Infinity, NaN, and negatives mean the browser doesn't know.
 * @param {number} seconds
 * @returns {string | null}
 */
export function formatDuration(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return null;

  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes <= 0) return "less than a minute";

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return plural(minutes, "minute");

  const hourLabel = plural(hours, "hour");
  if (minutes === 0) return hourLabel;
  return `${hourLabel} and ${plural(minutes, "minute")}`;
}

async function loadOsCpuBattery() {
  try {
    const [system, battery, isBrave] = await Promise.all([
      readOperatingSystem(),
      readBattery(),
      detectBrave(),
    ]);
    return {
      os: system.os,
      architecture: system.architecture,
      bitness: system.bitness,
      cores: readCores(),
      ram: readRam(),
      // Brave's getBattery() is a fixed answer: level 1, charging true.
      // Quoting it would show a full battery on a machine that is not.
      batteryLevel: isBrave ? null : battery.batteryLevel,
      isCharging: isBrave ? null : battery.isCharging,
      timeRemaining: isBrave ? null : battery.timeRemaining,
      browser: isBrave ? "Brave" : null,
    };
  } catch {
    return emptyProfile();
  }
}

async function readBrave() {
  if (!braveApiPresent()) return false;
  try {
    return (await navigator.brave.isBrave()) === true;
  } catch {
    return false;
  }
}

async function readOperatingSystem() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const platform = typeof navigator !== "undefined" ? navigator.platform || "" : "";
  const touch = typeof navigator !== "undefined" ? navigator.maxTouchPoints : null;
  const fallback = osFromUserAgent(ua, platform, touch);
  const uaData = typeof navigator !== "undefined" ? navigator.userAgentData : null;

  if (!uaData || typeof uaData.getHighEntropyValues !== "function") return fallback;

  try {
    const values = await uaData.getHighEntropyValues([
      "platform",
      "platformVersion",
      "architecture",
      "bitness",
    ]);
    const hinted = osFromClientHints(values);
    const merged = {
      os: hinted.os || fallback.os,
      architecture: hinted.architecture || fallback.architecture,
      bitness: hinted.bitness || fallback.bitness,
    };
    return noteIpadDesktop(merged, touch);
  } catch {
    return fallback;
  }
}

async function readBattery() {
  if (typeof navigator === "undefined" || !("getBattery" in navigator)) {
    return emptyBattery();
  }
  if (typeof navigator.getBattery !== "function") return emptyBattery();

  try {
    const battery = await navigator.getBattery();
    const batteryLevel = toPercent(battery?.level);
    const isCharging = typeof battery?.charging === "boolean" ? battery.charging : null;
    return {
      batteryLevel,
      isCharging,
      timeRemaining: remainingLabel(
        isCharging,
        batteryLevel,
        battery?.chargingTime,
        battery?.dischargingTime,
      ),
    };
  } catch {
    return emptyBattery();
  }
}

function readCores() {
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
  return typeof cores === "number" && Number.isFinite(cores) && cores > 0 ? Math.round(cores) : null;
}

function readRam() {
  const ram = typeof navigator !== "undefined" ? navigator.deviceMemory : undefined;
  return typeof ram === "number" && Number.isFinite(ram) && ram > 0 ? ram : null;
}

/**
 * Chromium reports Windows 11 as platformVersion 13 and above.
 * Windows 10 occupies the majors underneath that, and 0.x is older.
 * @param {string} version
 */
function windowsFromVersion(version) {
  const [majorRaw, minorRaw] = version.split(".");
  const major = parseInt(majorRaw, 10);
  const minor = parseInt(minorRaw, 10);
  if (!Number.isFinite(major)) return "Windows";
  if (major >= 13) return "Windows 11";
  if (major >= 1) return "Windows 10";
  if (minor === 1) return "Windows 7";
  if (minor === 2) return "Windows 8";
  if (minor === 3) return "Windows 8.1";
  return "Windows";
}

function windowsFromUserAgent(ua) {
  if (/Windows NT 10\.0/i.test(ua)) return "Windows 10 or 11";
  if (/Windows NT 6\.3/i.test(ua)) return "Windows 8.1";
  if (/Windows NT 6\.2/i.test(ua)) return "Windows 8";
  if (/Windows NT 6\.1/i.test(ua)) return "Windows 7";
  return "Windows";
}

function macFromVersion(version) {
  const [majorRaw, minorRaw] = version.split(".");
  const major = parseInt(majorRaw, 10);
  const minor = parseInt(minorRaw, 10);
  if (!Number.isFinite(major) || major <= 0) return "macOS";
  if (major === 10 && Number.isFinite(minor)) return `macOS 10.${minor}`;
  return `macOS ${major}`;
}

function macFromUserAgent(ua) {
  const version = ua.match(/Mac OS X (\d+)[_.](\d+)/i);
  if (!version) return "macOS";
  const major = Number(version[1]);
  const minor = Number(version[2]);
  // 10.15.7 is the frozen token Safari and Firefox still send on current Macs.
  if (major === 10 && minor === 15) return "macOS";
  if (major === 10) return `macOS 10.${minor}`;
  if (major > 10) return `macOS ${major}`;
  return "macOS";
}

function isIpadDesktop(maxTouchPoints) {
  return typeof maxTouchPoints === "number" && maxTouchPoints > 1;
}

function noteIpadDesktop(system, maxTouchPoints) {
  if (!isIpadDesktop(maxTouchPoints) || !system.os || !/^macOS\b/i.test(system.os)) return system;
  return {
    os: "iPadOS",
    architecture: "arm",
    bitness: system.bitness || "64",
  };
}

function namedMajor(version, name) {
  const major = parseInt(String(version).split(".")[0], 10);
  if (!Number.isFinite(major) || major <= 0) return name;
  return `${name} ${major}`;
}

function versionMatch(ua, pattern) {
  const match = ua.match(pattern);
  return match ? match[1] : "";
}

function architectureFromBlob(blob) {
  if (/aarch64|arm64/i.test(blob)) return { architecture: "arm", bitness: "64" };
  if (/\barm(v\d+)?\b/i.test(blob)) {
    return { architecture: "arm", bitness: /armv8/i.test(blob) ? "64" : null };
  }
  if (/Win64|WOW64|\bx64\b|x86_64|amd64/i.test(blob)) {
    return { architecture: "x86", bitness: "64" };
  }
  if (/\bi686\b|\bi386\b/i.test(blob)) return { architecture: "x86", bitness: "32" };
  return { architecture: null, bitness: null };
}

function normalizeArch(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (!text) return null;
  if (text === "arm" || text.includes("aarch")) return "arm";
  if (text === "x86" || text === "x64" || text === "x86_64" || text === "amd64") return "x86";
  return null;
}

function normalizeBitness(value) {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  if (text.includes("64")) return "64";
  if (text.includes("32")) return "32";
  return null;
}

function toPercent(level) {
  if (typeof level !== "number" || !Number.isFinite(level)) return null;
  return Math.min(100, Math.max(0, Math.round(level * 100)));
}

function remainingLabel(isCharging, batteryLevel, chargingTime, dischargingTime) {
  if (batteryLevel === 100 && isCharging) return "fully charged";
  const seconds = isCharging ? chargingTime : dischargingTime;
  return formatDuration(seconds);
}

function describeBrowser(profile) {
  if (profile.browser === "Brave") return "you're on brave.";
  return null;
}

function describeMachine(profile) {
  const os = osLabel(profile);
  if (!os) return null;
  return `you're on ${os}.`;
}

function describeBattery(profile) {
  if (profile.browser === "Brave") return "brave does not share a real battery level.";
  if (profile.batteryLevel == null || profile.isCharging == null) return null;
  const level = profile.batteryLevel;

  if (profile.isCharging && level === 100) {
    return "your battery is at 100% and plugged in.";
  }

  if (profile.isCharging) {
    const wait = chargeWait(profile.timeRemaining);
    return wait
      ? `your battery is at ${level}% and plugged in, with ${wait} left until full.`
      : `your battery is at ${level}% and plugged in.`;
  }

  if (profile.timeRemaining && profile.timeRemaining !== "fully charged") {
    const roughly = profile.timeRemaining === "less than a minute" ? "" : "about ";
    return `you're on battery at ${level}% with ${roughly}${profile.timeRemaining} left.`;
  }

  return `you're on battery at ${level}%.`;
}

function chargeWait(timeRemaining) {
  if (!timeRemaining || timeRemaining === "fully charged") return null;
  if (timeRemaining === "less than a minute") return "less than a minute";
  return `about ${timeRemaining}`;
}

function osLabel(profile) {
  if (!profile.os) return null;
  const bits = [];
  if (profile.architecture === "arm") bits.push("arm");
  if (profile.bitness === "64" || profile.bitness === "32") bits.push(`${profile.bitness}-bit`);
  if (bits.length === 0) return profile.os;
  return `${profile.os} (${bits.join(", ")})`;
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function emptyBattery() {
  return { batteryLevel: null, isCharging: null, timeRemaining: null };
}

function emptyProfile() {
  return {
    os: null,
    architecture: null,
    bitness: null,
    cores: null,
    ram: null,
    batteryLevel: null,
    isCharging: null,
    timeRemaining: null,
    browser: null,
  };
}
