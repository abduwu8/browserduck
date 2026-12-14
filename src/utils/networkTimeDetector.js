/**
 * Local time comes from the device clock. City, ISP, and address come from
 * a public IP lookup, which an ad blocker or a rate limit can stop.
 * Nothing here is stored.
 *
 * @typedef {Object} LocalTimeProfile
 * @property {string | null} timeZone
 * @property {number} hour Hour in local time, 0-23.
 * @property {string} formattedTime e.g. "12:40 a.m."
 *
 * @typedef {Object} NetworkProfile
 * @property {boolean} available
 * @property {string | null} ip
 * @property {string | null} city
 * @property {string | null} region
 * @property {string | null} countryCode
 * @property {string | null} isp
 * @property {string | null} asn
 * @property {string | null} timeZone IANA zone of the connection, when the lookup has one.
 * @property {string | null} utcOffset Current UTC offset of that zone, like "+05:30".
 * @property {string | null} source
 */

/** Smallest real timezone step. A smaller gap is rounding, not a different zone. */
const OFFSET_STEP_MINUTES = 15;

const IPAPI_URL = "https://ipapi.co/json/";
const IPWHO_URL = "https://ipwho.is/";
const LOOKUP_TIMEOUT_MS = 6000;

/** @type {Promise<NetworkProfile> | null} */
let networkPromise = null;

/**
 * @returns {LocalTimeProfile}
 */
export function detectLocalTime(now = new Date()) {
  return {
    timeZone: readTimeZone(),
    hour: now.getHours(),
    formattedTime: formatLocalTime(now),
  };
}

function readTimeZone() {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof resolved === "string" && resolved.trim() ? resolved.trim() : null;
  } catch {
    return null;
  }
}

/**
 * @param {Date} date
 * @returns {string}
 */
export function formatLocalTime(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  let hour = "";
  let minute = "";
  let dayPeriod = "";

  for (const part of parts) {
    if (part.type === "hour") hour = part.value;
    if (part.type === "minute") minute = part.value;
    if (part.type === "dayPeriod") dayPeriod = part.value;
  }

  const suffix = /^a/i.test(dayPeriod) ? "a.m." : "p.m.";
  return `${hour}:${minute} ${suffix}`;
}

/**
 * One lookup per page load. ipapi.co first, ipwho.is if that call is blocked
 * or rate-limited. Resolves with an empty profile instead of rejecting.
 * @returns {Promise<NetworkProfile>}
 */
export function detectNetwork() {
  if (!networkPromise) networkPromise = loadNetwork();
  return networkPromise;
}

async function loadNetwork() {
  const primary = fromIpapi(await readJson(IPAPI_URL));
  if (primary) return primary;

  const fallback = fromIpwho(await readJson(IPWHO_URL));
  if (fallback) return fallback;

  return emptyNetwork();
}

/**
 * @param {string} url
 */
async function readJson(url) {
  try {
    const response = await fetch(url, { signal: timeoutSignal(LOOKUP_TIMEOUT_MS) });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

function fromIpapi(data) {
  if (!data || data.error) return null;

  const isp = cleanIsp(data.org);
  const profile = {
    available: true,
    ip: cleanText(data.ip),
    city: cleanPlace(data.city),
    region: cleanPlace(data.region),
    countryCode: cleanCountry(data.country_code || data.country),
    isp,
    asn: cleanAsn(data.asn, data.org),
    timeZone: cleanTimeZone(data.timezone),
    utcOffset: cleanUtcOffset(data.utc_offset),
    source: "ipapi.co",
  };

  return hasNetworkSignal(profile) ? profile : null;
}

function fromIpwho(data) {
  if (!data || data.success === false) return null;

  const connection = data.connection && typeof data.connection === "object" ? data.connection : {};
  const zone = data.timezone && typeof data.timezone === "object" ? data.timezone : {};
  const isp = cleanIsp(connection.isp || connection.org);
  const profile = {
    available: true,
    ip: cleanText(data.ip),
    city: cleanPlace(data.city),
    region: cleanPlace(data.region),
    countryCode: cleanCountry(data.country_code),
    isp,
    asn: cleanAsn(connection.asn, connection.org || connection.isp),
    timeZone: cleanTimeZone(typeof data.timezone === "string" ? data.timezone : zone.id),
    utcOffset: cleanUtcOffset(zone.utc),
    source: "ipwho.is",
  };

  return hasNetworkSignal(profile) ? profile : null;
}

/**
 * @param {NetworkProfile} profile
 */
function hasNetworkSignal(profile) {
  return Boolean(
    profile.ip || profile.city || profile.region || profile.countryCode || profile.isp || profile.timeZone,
  );
}

function emptyNetwork() {
  return {
    available: false,
    ip: null,
    city: null,
    region: null,
    countryCode: null,
    isp: null,
    asn: null,
    timeZone: null,
    utcOffset: null,
    source: null,
  };
}

/**
 * Device clock offset versus the timezone of the public connection.
 * A VPN moves the connection and usually leaves the device clock where it was,
 * so a gap of one zone-step or more is the clue. Travel with an old timezone
 * still set looks the same, which is why the wording stays "most likely".
 *
 * @param {LocalTimeProfile | null | undefined} localTime
 * @param {NetworkProfile | null | undefined} network
 * @param {Date} [date]
 * @returns {{ likely: boolean, deviceZone: string | null, connectionZone: string | null, deviceLabel: string, connectionLabel: string } | null}
 */
export function detectVpnHint(localTime, network, date = new Date()) {
  if (!network?.available) return null;

  const deviceOffset = -date.getTimezoneOffset();
  const connectionOffset = connectionOffsetMinutes(network, date);
  if (connectionOffset == null || !Number.isFinite(deviceOffset)) return null;

  const deviceZone = localTime?.timeZone ?? null;
  const connectionZone = network.timeZone;
  return {
    likely: Math.abs(deviceOffset - connectionOffset) >= OFFSET_STEP_MINUTES,
    deviceZone,
    connectionZone,
    deviceLabel: deviceZone || formatUtcOffset(deviceOffset),
    connectionLabel: connectionZone || formatUtcOffset(connectionOffset),
  };
}

/**
 * @param {NetworkProfile} network
 * @param {Date} date
 * @returns {number | null}
 */
function connectionOffsetMinutes(network, date) {
  if (network.timeZone) {
    const fromZone = zoneOffsetMinutes(network.timeZone, date);
    if (fromZone != null) return fromZone;
  }
  return offsetFromUtcString(network.utcOffset);
}

/**
 * Minutes east of UTC for an IANA zone at `date`.
 * @param {string} timeZone
 * @param {Date} date
 * @returns {number | null}
 */
function zoneOffsetMinutes(timeZone, date) {
  try {
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
      hour: "2-digit",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value;
    const parsed = offsetFromTimeZoneName(name);
    if (parsed != null) return parsed;
  } catch {
    return null;
  }
  return null;
}

/**
 * @param {string | undefined} name "GMT+05:30", "GMT-4", or "GMT"
 * @returns {number | null}
 */
function offsetFromTimeZoneName(name) {
  if (!name) return null;
  if (name === "GMT" || name === "UTC") return 0;
  const match = name.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3] || 0);
  if (minutes > 14 * 60) return null;
  return (match[1] === "-" ? -1 : 1) * minutes;
}

/**
 * @param {number} minutes
 * @returns {string}
 */
export function formatUtcOffset(minutes) {
  if (!Number.isFinite(minutes)) return "UTC";
  const rounded = Math.round(minutes);
  if (rounded === 0) return "UTC";
  const sign = rounded < 0 ? "-" : "+";
  const absolute = Math.abs(rounded);
  const hours = Math.floor(absolute / 60);
  const mins = absolute % 60;
  return `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

function cleanText(value) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text || null;
}

function cleanPlace(value) {
  const text = cleanText(value);
  if (!text) return null;
  if (/^(unknown|none|null|n\/a|undefined|-)$/i.test(text)) return null;
  return text;
}

function cleanTimeZone(value) {
  const text = cleanText(value);
  if (!text || text.length > 80) return null;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: text }).format();
    return text;
  } catch {
    return null;
  }
}

function cleanUtcOffset(value) {
  const text = cleanText(typeof value === "number" ? String(value) : value);
  if (!text) return null;
  const match = text.match(/^([+-])(\d{1,2}):?(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 14 || minutes > 59) return null;
  return `${match[1]}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * @param {string | null | undefined} offset
 * @returns {number | null}
 */
function offsetFromUtcString(offset) {
  if (!offset) return null;
  const match = offset.match(/^([+-])(\d{2}):(\d{2})$/);
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return (match[1] === "-" ? -1 : 1) * minutes;
}

function cleanCountry(value) {
  const text = cleanText(value);
  if (!text || !/^[A-Za-z]{2}$/.test(text)) return null;
  return text.toUpperCase();
}

function cleanIsp(value) {
  const text = cleanText(value);
  if (!text) return null;
  const stripped = text.replace(/^AS\d+\s+/i, "").trim();
  return stripped || null;
}

function cleanAsn(primary, fallbackText) {
  const direct = formatAsn(primary);
  if (direct) return direct;
  if (typeof fallbackText !== "string") return null;
  const match = fallbackText.match(/\bAS(\d+)\b/i);
  return match ? `AS${match[1]}` : null;
}

function formatAsn(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return `AS${Math.round(value)}`;
  }
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(?:AS\s*)?(\d+)$/i);
  return match ? `AS${match[1]}` : null;
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}
