import { useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { TextHighlighter } from "./TextHighlighter";

const HIGHLIGHT = "hsl(25, 90%, 80%)";

function Mark({ children }) {
  return <TextHighlighter highlightColor={HIGHLIGHT}>{children}</TextHighlighter>;
}

const WhyBrowser = ({ onBack }) => {
  const reduce = useReducedMotion();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <motion.article
      className="why"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
    >
      <button type="button" className="back-link" onClick={onBack}>
        <span className="next-arrow" aria-hidden="true">
          ←
        </span>
        back
      </button>

      <h1>Why does your browser share all this?</h1>

      <p className="why-lead">
        <Mark>Because websites need it to work.</Mark>
      </p>

      <p>
        When you open a page, your browser quietly tells the site a few basic things so the page
        looks right on your screen. Without this, websites would show up broken, too big, too
        small, or in the wrong language.
      </p>

      <p>Your browser shares things like:</p>

      <ul className="why-list">
        <li>Your screen size, so the page fits your phone or laptop</li>
        <li>Your language, so you see English instead of French</li>
        <li>Your time zone, so dates and times show correctly</li>
        <li>Your device and browser type, so videos and features work properly</li>
        <li>Your fonts, so text looks the way the designer intended</li>
      </ul>

      <p>
        None of this is secret, and none of it is bad on its own. It&apos;s how the internet
        normally works.
      </p>

      <h2>So where&apos;s the problem?</h2>

      <p>
        Each detail alone is harmless. Millions of people have the same screen size or speak the
        same language.
      </p>

      <p>But put them all together and something interesting happens.</p>

      <p>
        Think of it like describing a person. &quot;Tall&quot; fits a lot of people. &quot;Tall,
        with a red jacket&quot; fits fewer. &quot;Tall, red jacket, left-handed, wearing green
        sneakers, carrying a blue umbrella&quot; probably fits only one person in the whole crowd.
      </p>

      <p>
        Websites do the same thing with your device. They combine dozens of small details into one
        unique combination. This is called a <Mark>fingerprint</Mark>.
      </p>

      <h2>Why is it called a fingerprint?</h2>

      <p>
        Your real fingerprint isn&apos;t a name tag. It&apos;s just a pattern that happens to be
        unique to you. Your device&apos;s pattern works the same way. A website doesn&apos;t need
        to know your name. It only needs to notice, &quot;This is the same device that visited last
        week.&quot;
      </p>

      <h2>Why can&apos;t &quot;Reject All&quot; stop it?</h2>

      <p>
        Cookies are files a website saves on your device. You can say no to them.
      </p>

      <p>
        A fingerprint is different. <Mark>Nothing is saved on your device.</Mark> The website just
        looks at what your browser already hands over to load the page. Rejecting cookies
        doesn&apos;t help because there&apos;s nothing to reject.
      </p>

      <h2>TLDR</h2>

      <p>
        Your browser shares ordinary details so pages can load. Together, those details can
        recognize this device again. <Mark>Rejecting cookies doesn&apos;t stop it</Mark>, because
        nothing was saved.
      </p>
    </motion.article>
  );
};

export default WhyBrowser;
