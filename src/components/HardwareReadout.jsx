import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { detectHardware } from "../utils/hardwareDetector";
import { detectLocalTime, detectNetwork, detectVpnHint } from "../utils/networkTimeDetector";
import { braveApiPresent, detectBrave } from "../utils/osCpuBatteryDetector";
import { TextHighlighter } from "./TextHighlighter";

const HIGHLIGHT = "hsl(25, 90%, 80%)";
const FADE_EASE = [0.22, 1, 0.36, 1];

function Mark({ children }) {
  return <TextHighlighter highlightColor={HIGHLIGHT}>{children}</TextHighlighter>;
}

function Fade({ as = "div", delay = 0, className, children, ...rest }) {
  const reduce = useReducedMotion();
  const Comp = motion[as];

  return (
    <Comp
      className={className}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduce ? { duration: 0 } : { duration: 0.7, ease: FADE_EASE, delay }
      }
      {...rest}
    >
      {children}
    </Comp>
  );
}

function FactLine({ id, children, source, delay = 0 }) {
  const [open, setOpen] = useState(false);

  if (!source) {
    return (
      <Fade as="p" delay={delay} className="readout-line">
        {children}
      </Fade>
    );
  }

  return (
    <Fade as="div" delay={delay} className={`readout-line fact${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="fact-hit"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {children}
        <span className="fact-cue">Click to know where this came from</span>
      </button>
      <p className="fact-note" id={id} hidden={!open}>
        {source.before}
        <span className="fact-api">{source.api}</span>
        {source.after}
      </p>
    </Fade>
  );
}

const HardwareReadout = ({ osProfile = null, onExplain }) => {
  const [hardware, setHardware] = useState(() => detectHardware({ skipGpu: braveApiPresent() }));
  const [gpuReady, setGpuReady] = useState(() => !braveApiPresent());
  const [isBrave, setIsBrave] = useState(() => (braveApiPresent() ? null : false));
  const [shown, setShown] = useState(0);
  const [localTime] = useState(() => detectLocalTime());
  const [network, setNetwork] = useState(null);
  const [networkReady, setNetworkReady] = useState(false);
  const braveKnown = isBrave !== null;
  const hideGpu = !braveKnown || isBrave || hardware.gpu?.skipped;
  const hideRam = !braveKnown || isBrave;
  const localReady = braveKnown && gpuReady && osProfile != null;
  const sections = localReady
    ? buildSections({
        hardware,
        osProfile,
        localTime,
        network,
        networkReady,
        hideGpu,
        hideRam,
      })
    : [];
  const visible = sections.slice(0, shown);
  const stillLoading = !localReady || !networkReady;
  const showReveal = shown < sections.length || stillLoading;

  useEffect(() => {
    let live = true;

    if (braveApiPresent()) {
      detectBrave().then((brave) => {
        if (!live) return;
        setIsBrave(brave);
        if (!brave) setHardware(detectHardware());
        setGpuReady(true);
      });
    }

    detectNetwork().then((result) => {
      if (!live) return;
      setNetwork(result);
      setNetworkReady(true);
    });

    return () => {
      live = false;
    };
  }, []);

  function revealNext() {
    setShown((count) => (count < sections.length ? count + 1 : count));
  }

  return (
    <div className="readout">
      <div className="readout-intro">
        <Fade as="p" delay={0}>
          <Mark>9 out of 10 browsers</Mark> can be recognized{" "}
          <Mark>without a single cookie</Mark>, just from the{" "}
          <Mark>tiny device details</Mark> they share automatically.
        </Fade>
        <Fade as="p" delay={0.08}>
          You know the routine by now. A website loads, a pop-up blocks the screen, and you
          immediately tap <Mark>&quot;Reject All&quot;</Mark> to stop it from tracking you. You close
          the box and feel a little safer.
        </Fade>
        <Fade as="p" delay={0.16}>
          Here is the catch: websites <Mark>don&apos;t need cookies</Mark> to recognize you anymore.
        </Fade>
        <Fade as="p" delay={0.24}>
          This page <Mark>hasn&apos;t saved a single file</Mark> on your device. It didn&apos;t ask
          for your <Mark>camera, location, or any permissions</Mark>. You haven&apos;t even clicked
          a button yet.
        </Fade>
        <Fade as="p" delay={0.32}>
          Still, your phone or computer started giving away clues about you{" "}
          <Mark>the exact second this page opened</Mark>.
        </Fade>
        <Fade as="p" delay={0.4}>
          Here is <Mark>everything it just told me</Mark>.
        </Fade>
      </div>

      {visible.map((section) => (
        <section key={section.id} className="readout-block">
          <Fade as="h2" className="readout-heading">
            {section.title}
          </Fade>
          <SectionLines section={section} />
        </section>
      ))}

      {showReveal ? (
        <div className="reveal-row">
          <button type="button" className="reveal" onClick={revealNext}>
            reveal
          </button>
        </div>
      ) : (
        <>
          <details className="raw">
            <summary>view raw signals</summary>
            <dl className="raw-list">
              {rawRows(hardware, localTime, network, networkReady, osProfile, gpuReady, isBrave).map(
                ([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ),
              )}
            </dl>
          </details>
          <Fade as="div" className="readout-close" id="readout-close">
            <p>
              All of this was <Mark>fetched from your browser</Mark>.{" "}
              <Mark>Nothing was saved</Mark>.
            </p>
            <button type="button" className="next-link" onClick={onExplain}>
              <img className="next-mark" src="/logo.png" alt="" width="22" height="22" />
              <span className="next-label">
                Understand why your browser{" "}
                <span className="next-tail">
                  does this
                  <span className="next-arrow" aria-hidden="true">
                    →
                  </span>
                </span>
              </span>
            </button>
          </Fade>
        </>
      )}
    </div>
  );
};

function SectionLines({ section }) {
  return section.lines.map((item, index) => (
    <FactLine
      key={item.id}
      id={`${section.id}-${item.id}`}
      source={item.source}
      delay={0.08 + index * 0.07}
    >
      {item.body}
    </FactLine>
  ));
}

function buildSections({ hardware, osProfile, localTime, network, networkReady, hideGpu, hideRam }) {
  const sections = [
    usingSection(osProfile),
    insideSection(hardware, { hideGpu, hideRam }),
    screenSection(hardware.display),
    powerSection(osProfile),
    clockSection(localTime),
  ];

  if (networkReady) sections.push(whereSection(network, localTime));

  return sections.filter((section) => section.lines.length > 0);
}

function usingSection(profile) {
  const lines = [];
  if (profile?.os) {
    lines.push(line("os", <>You&apos;re using <Mark>{profile.os}</Mark>.</>));
  } else {
    lines.push(line("os", "The operating system did not give its name."));
  }

  const arch = architecturePhrase(profile);
  if (arch) {
    lines.push(line("arch", <>The processor reports itself as <Mark>{arch}</Mark>.</>));
  }

  if (profile?.browser === "Brave") {
    lines.push(
      line(
        "browser",
        <>
          The browser is <Mark>Brave</Mark>. Almost no other browser will say its own name out loud.
        </>,
        note(
          "navigator.brave",
          "This browser introduces itself through ",
          ", which other browsers simply do not offer.",
        ),
      ),
    );
  }

  return { id: "using", title: "What you are using", lines };
}

function insideSection(hardware, { hideGpu, hideRam }) {
  const lines = [];
  const cores = hardware?.cpu?.cores;
  const coreNote = note(
    "hardwareConcurrency",
    "Your browser already knows how many processors it can use, and it shares that count through ",
    ".",
  );
  if (cores == null) {
    lines.push(line("cores", "No CPU core count showed up.", coreNote));
  } else {
    const label = cores === 1 ? "core" : "cores";
    lines.push(
      line(
        "cores",
        <>
          The CPU exposes <Mark>{`${cores} ${label}`}</Mark>. A page reads that number directly, and
          some privacy modes report fewer than the chip has.
        </>,
        coreNote,
      ),
    );
  }

  if (hideRam) {
    lines.push(
      line(
        "ram",
        "Brave's memory number is not the real amount installed, so it is left out.",
        note(
          "deviceMemory",
          "Brave answers ",
          " with a stand-in figure, so the real amount stays hidden.",
        ),
      ),
    );
  } else if (hardware?.cpu?.ramGb == null) {
    lines.push(
      line(
        "ram",
        "This browser did not report a memory size.",
        note("deviceMemory", "This browser was asked for a memory size through ", ", and it stayed quiet."),
      ),
    );
  } else {
    lines.push(
      line(
        "ram",
        <>
          Memory is reported as <Mark>{formatGb(hardware.cpu.ramGb)}</Mark>. Chrome-based browsers
          only share a rounded floor, so the real amount can be higher.
        </>,
        note(
          "deviceMemory",
          "Your browser volunteers a rough memory size through ",
          ", and it never asks you first.",
        ),
      ),
    );
  }

  if (hideGpu) {
    lines.push(
      line(
        "gpu",
        "Brave does not share a graphics card name.",
        note("WebGL", "Brave blocks the graphics card name that ", " would normally give away."),
      ),
    );
  } else {
    const gpuLine = graphicsLine(hardware?.gpu);
    if (gpuLine) lines.push(gpuLine);
  }

  return { id: "inside", title: "What is inside", lines };
}

function graphicsLine(gpu) {
  const quiet = note(
    "WebGL",
    "The browser was asked for a graphics name through ",
    ", and it did not give one.",
  );
  if (!gpu?.supported) return line("gpu", "No graphics card showed up.", quiet);
  const name = gpu.rendererName;
  if (!name || isGenericRenderer(name)) return line("gpu", "No graphics card name showed up.", quiet);
  return line(
    "gpu",
    <>
      The graphics card is <Mark>{name}</Mark>. WebGL hands that name over without a permission
      prompt.
    </>,
    note(
      "WebGL",
      "While preparing to draw the page, your browser names the graphics card through ",
      ". No prompt appears.",
    ),
  );
}

function screenSection(display) {
  if (!display?.width || !display?.height) {
    return {
      id: "screen",
      title: "The screen",
      lines: [
        line(
          "screen",
          "No screen size showed up.",
          note("Screen", "The browser was asked to measure the display through ", ", and nothing came back."),
        ),
      ],
    };
  }

  const res = `${display.width} × ${display.height}`;
  return {
    id: "screen",
    title: "The screen",
    lines: [
      line(
        "screen",
        <>
          The screen is <Mark>{res}</Mark> at <Mark>{formatRatio(display.devicePixelRatio)}</Mark>,{" "}
          {touchPhrase(display.maxTouchPoints)}. That size is the display the browser is drawing on,
          not a permission you granted.
        </>,
        note(
          "Screen",
          "Your browser measures the display it is already drawing on through ",
          ", including sharpness and touch.",
        ),
      ),
    ],
  };
}

function powerSection(profile) {
  if (profile?.browser === "Brave") {
    return {
      id: "power",
      title: "How it is powered",
      lines: [
        line(
          "battery",
          "Brave always reports a full battery that is plugged in, so the real charge is left out.",
          note(
            "getBattery",
            "Brave answers ",
            " with 100% and charging, no matter what the battery is actually doing.",
          ),
        ),
      ],
    };
  }

  const body = batteryBody(profile);
  if (!body) return { id: "power", title: "How it is powered", lines: [] };
  return {
    id: "power",
    title: "How it is powered",
    lines: [
      line(
        "battery",
        body,
        note(
          "getBattery",
          "Your browser is already watching the battery, and it reports the level through ",
          ".",
        ),
      ),
    ],
  };
}

function batteryBody(profile) {
  if (!profile || profile.batteryLevel == null || profile.isCharging == null) return null;
  const level = `${profile.batteryLevel}%`;

  if (profile.isCharging && profile.batteryLevel === 100) {
    return (
      <>
        The battery is <Mark>fully charged</Mark> and plugged in.
      </>
    );
  }

  if (profile.isCharging) {
    const wait = chargeWait(profile.timeRemaining);
    return wait ? (
      <>
        The battery is at <Mark>{level}</Mark> and plugged in, with <Mark>{wait}</Mark> until full.
      </>
    ) : (
      <>
        The battery is at <Mark>{level}</Mark> and plugged in.
      </>
    );
  }

  if (profile.timeRemaining && profile.timeRemaining !== "fully charged") {
    const roughly = profile.timeRemaining === "less than a minute" ? "" : "about ";
    return (
      <>
        You&apos;re on battery at <Mark>{level}</Mark>, with {roughly}
        <Mark>{profile.timeRemaining}</Mark> left.
      </>
    );
  }

  return (
    <>
      You&apos;re on battery at <Mark>{level}</Mark>.
    </>
  );
}

function clockSection(localTime) {
  const zone = localTime?.timeZone;
  const time = localTime?.formattedTime;
  if (!time) {
    return {
      id: "clock",
      title: "What time it is",
      lines: [
        line(
          "time",
          "The device clock did not report a time.",
          note("Intl", "The page tried to read the device clock through ", ", and it did not answer."),
        ),
      ],
    };
  }

  return {
    id: "clock",
    title: "What time it is",
    lines: [
      line(
        "time",
        <>
          The clock says <Mark>{zone ? `${time} (${zone})` : time}</Mark>. The timezone travels with
          the device. No cookie is required to read it.
        </>,
        note("Intl", "Your browser reads the clock and timezone already set on this device through ", "."),
      ),
    ],
  };
}

function whereSection(network, localTime) {
  const lines = [];
  const isp = network?.isp ? network.isp.replace(/\.+$/, "") : "";
  const place = network?.available ? placeText(network) : "";
  const vpn = network?.available ? detectVpnHint(localTime, network) : null;

  if (isp) {
    lines.push(
      line(
        "isp",
        <>
          The connection is through <Mark>{isp}</Mark>.
        </>,
        lookupNote(network, " which company carries this connection."),
      ),
    );
  }

  if (place) {
    lines.push(
      line(
        "place",
        <>
          That network places you in <Mark>{place}</Mark>. This is where the connection comes out,
          not a GPS fix.
        </>,
        lookupNote(network, " which city this connection comes from, not your GPS pin."),
      ),
    );
  }

  if (network?.ip) {
    lines.push(
      line(
        "ip",
        <>
          The public address seen by the lookup is <Mark>{network.ip}</Mark>.
        </>,
        lookupNote(network, " for the public address of this connection."),
      ),
    );
  }

  if (vpn?.likely) {
    lines.push(
      line(
        "vpn",
        <>
          Your clock is in <Mark>{vpn.deviceLabel}</Mark>, and this connection is in{" "}
          <Mark>{vpn.connectionLabel}</Mark>. You are most likely using a VPN.
        </>,
        lookupNote(network, " for the timezone of this connection, then compared it with the device clock."),
      ),
    );
  }

  if (network?.asn) {
    lines.push(
      line(
        "asn",
        <>
          The provider&apos;s network number is <Mark>{String(network.asn)}</Mark>.
        </>,
        lookupNote(network, " for this provider's network number."),
      ),
    );
  }

  if (lines.length === 0) {
    lines.push(
      line(
        "missing",
        "The network lookup did not return a provider or a place. An ad blocker or a rate limit can stop it.",
        note("ipapi.co", "The page asked ", " for this connection, and no answer came back."),
      ),
    );
  }

  return { id: "where", title: "Where you are", lines };
}

function line(id, body, source = null) {
  return { id, body, source };
}

function note(api, before, after) {
  return { api, before, after };
}

function lookupNote(network, after) {
  return note(network?.source || "ipapi.co", "Your browser asked ", after);
}

const GENERIC_RENDERER =
  /^(webkit|webkit webgl|mozilla|gecko|google inc\.?|chromium|mesa offscreen|unknown|experimental webgl)$/i;

function isGenericRenderer(name) {
  return GENERIC_RENDERER.test(name);
}

function architecturePhrase(profile) {
  if (!profile) return null;
  const parts = [];
  if (profile.bitness === "64" || profile.bitness === "32") parts.push(`${profile.bitness}-bit`);
  if (profile.architecture === "arm") parts.push("ARM");
  else if (profile.architecture === "x86") parts.push("x86");
  return parts.length ? parts.join(" ") : null;
}

function formatGb(value) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded} GB`;
}

function formatRatio(dpr) {
  if (typeof dpr !== "number" || !Number.isFinite(dpr)) return "an unknown pixel ratio";
  const rounded = Math.round(dpr * 100) / 100;
  return `${rounded}×`;
}

function touchPhrase(points) {
  if (typeof points !== "number") return "and touch support was not reported";
  if (points <= 0) return "with no touch points";
  if (points === 1) return "with 1 touch point";
  return `with ${points} touch points`;
}

function chargeWait(timeRemaining) {
  if (!timeRemaining || timeRemaining === "fully charged") return null;
  if (timeRemaining === "less than a minute") return "less than a minute";
  return `about ${timeRemaining}`;
}

function placeText(network) {
  const parts = [network.city, network.region, network.countryCode].filter(Boolean);
  return parts
    .filter((part, index) => index === 0 || part.toLowerCase() !== parts[index - 1].toLowerCase())
    .join(", ");
}

function rawRows(hardware, localTime, network, networkReady, osProfile, gpuReady, isBrave) {
  const gpu = hardware?.gpu ?? {};
  const cpu = hardware?.cpu ?? {};
  const display = hardware?.display ?? {};
  const place = [network?.city, network?.region, network?.countryCode].filter(Boolean).join(", ");

  return [
    ...(osProfile?.browser ? [["Browser", osProfile.browser]] : []),
    ["WebGL renderer", gpuText(gpu, gpu.rendererRaw, gpuReady)],
    ["Readable GPU name", gpuText(gpu, gpu.rendererName, gpuReady)],
    ["WebGL vendor", gpuText(gpu, gpu.vendor, gpuReady)],
    ["CPU cores", cpu.cores == null ? "not reported" : String(cpu.cores)],
    ...(isBrave ? [] : [["RAM", cpu.ramGb == null ? "not reported" : `${cpu.ramGb} GB`]]),
    ["Operating system", osField(osProfile, osProfile?.os)],
    ["CPU architecture", osField(osProfile, architectureText(osProfile))],
    ["Battery", batteryField(isBrave, osProfile, percentText(osProfile))],
    ["Charging", batteryField(isBrave, osProfile, chargingText(osProfile))],
    ["Time remaining", batteryField(isBrave, osProfile, osProfile?.timeRemaining)],
    [
      "Screen",
      display.width && display.height ? `${display.width} × ${display.height}` : "unavailable",
    ],
    [
      "Device pixel ratio",
      display.devicePixelRatio == null ? "unavailable" : String(display.devicePixelRatio),
    ],
    [
      "Max touch points",
      display.maxTouchPoints == null ? "unavailable" : String(display.maxTouchPoints),
    ],
    ["Local time", localTime?.formattedTime ?? "unavailable"],
    ["Timezone", localTime?.timeZone ?? "unavailable"],
    ["Hour (24-hour)", localTime?.hour == null ? "unavailable" : String(localTime.hour)],
    ["IP address", networkField(networkReady, network?.ip)],
    ["Location", networkField(networkReady, place)],
    ["Network provider", networkField(networkReady, network?.isp)],
    ["ASN", networkField(networkReady, network?.asn)],
    ["Connection timezone", networkField(networkReady, network?.timeZone)],
    ["Clock vs connection", vpnText(networkReady, localTime, network)],
    ["Lookup source", networkField(networkReady, network?.source)],
  ];
}

function vpnText(networkReady, localTime, network) {
  if (!networkReady) return "looking up";
  const hint = detectVpnHint(localTime, network);
  if (!hint) return "not compared";
  return hint.likely ? "timezones differ" : "timezones match";
}

function gpuText(gpu, value, gpuReady) {
  if (gpu?.skipped) return gpuReady ? "not available in Brave" : "checking";
  if (value == null || value === "") return "unavailable";
  return String(value);
}

function batteryField(isBrave, profile, value) {
  if (isBrave) return "not available in Brave";
  return osField(profile, value);
}

function osField(profile, value) {
  if (!profile) return "looking up";
  if (value == null || value === "") return "not reported";
  return String(value);
}

function architectureText(profile) {
  if (!profile) return null;
  const parts = [];
  if (profile.architecture) parts.push(profile.architecture);
  if (profile.bitness) parts.push(`${profile.bitness}-bit`);
  return parts.length ? parts.join(", ") : null;
}

function percentText(profile) {
  if (!profile || profile.batteryLevel == null) return null;
  return `${profile.batteryLevel}%`;
}

function chargingText(profile) {
  if (!profile || profile.isCharging == null) return null;
  return profile.isCharging ? "plugged in" : "on battery";
}

function networkField(ready, value) {
  if (!ready) return "looking up";
  if (value == null || value === "") return "unavailable";
  return String(value);
}

export default HardwareReadout;
