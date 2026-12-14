import { useEffect, useState } from "react";
import { SiGithub } from "react-icons/si";
import HardwareReadout from "./components/HardwareReadout";
import WhyBrowser from "./components/WhyBrowser";
import { detectOsCpuBattery } from "./utils/osCpuBatteryDetector";

const GITHUB_URL = "https://github.com/abduwu8/browserduck";
const SHOW_GITHUB = false;

function GitHubMark() {
  if (!SHOW_GITHUB) return null;

  return (
    <a className="corner-github" href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="GitHub">
      <SiGithub aria-hidden="true" />
    </a>
  );
}

const App = () => {
  const [osProfile, setOsProfile] = useState(null);
  const [page, setPage] = useState("readout");

  useEffect(() => {
    let live = true;

    detectOsCpuBattery().then((profile) => {
      if (live) setOsProfile(profile);
    });

    return () => {
      live = false;
    };
  }, []);

  function openWhy() {
    setPage("why");
  }

  function backToReadout() {
    setPage("readout");
    requestAnimationFrame(() => {
      document.getElementById("readout-close")?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <main>
      <section className="hero wrap">
        <GitHubMark />
        <div hidden={page !== "readout"}>
          <HardwareReadout osProfile={osProfile} onExplain={openWhy} />
        </div>
        {page === "why" && <WhyBrowser onBack={backToReadout} />}
      </section>
    </main>
  );
};

export default App;
