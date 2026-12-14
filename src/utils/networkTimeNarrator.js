/**
 * Turn local time and network lookup results into short factual lines.
 */

import { detectLocalTime, detectNetwork, detectVpnHint } from "./networkTimeDetector";

/**
 * Runs the detector and returns the spoken lines.
 * Pass a time profile to keep the sentence aligned with a snapshot
 * already shown on the page.
 * @param {import('./networkTimeDetector.js').LocalTimeProfile} [localTime]
 * @returns {Promise<string[]>}
 */
export async function getNetworkTimeNarrative(localTime = detectLocalTime()) {
  const network = await detectNetwork();
  return narrateNetworkTime({ localTime, network });
}

/**
 * @param {{ localTime: import('./networkTimeDetector.js').LocalTimeProfile, network: import('./networkTimeDetector.js').NetworkProfile | null }} profile
 * @returns {string[]}
 */
export function narrateNetworkTime({ localTime, network }) {
  const lines = [describeTime(localTime)];

  if (network?.available) {
    const networkLine = describeNetwork(network);
    if (networkLine) lines.push(networkLine);

    const locationLine = describeLocation(network);
    if (locationLine) lines.push(locationLine);

    const vpnLine = describeVpn(localTime, network);
    if (vpnLine) lines.push(vpnLine);
  }

  return lines;
}

function describeNetwork(network) {
  if (!network.isp) return null;
  const name = network.isp.replace(/\.+$/, "");
  return `you're on ${name}.`;
}

/**
 * @param {import('./networkTimeDetector.js').LocalTimeProfile} localTime
 */
function describeTime(localTime) {
  const zone = localTime.timeZone ? ` (${localTime.timeZone})` : "";
  return `local time is ${localTime.formattedTime}${zone}.`;
}

function describeVpn(localTime, network) {
  const hint = detectVpnHint(localTime, network);
  if (!hint?.likely) return null;
  return `your clock is in ${hint.deviceLabel}, while this connection is in ${hint.connectionLabel}, so you are most likely using a VPN.`;
}

function describeLocation(network) {
  const parts = placeParts(network);
  if (parts.length === 0) return null;
  return `you're in ${parts.join(", ")}.`;
}

function placeParts(network) {
  const parts = [network.city, network.region, network.countryCode].filter(Boolean);
  return parts.filter((part, index) => {
    if (index === 0) return true;
    return part.toLowerCase() !== parts[index - 1].toLowerCase();
  });
}
