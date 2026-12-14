import { useEffect, useRef, useState } from "react";

export function TextHighlighter({
  children,
  className = "",
  highlightColor = "hsl(25, 90%, 80%)",
  delay = 0.4,
}) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) {
      setOn(true);
      return;
    }

    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        frame = requestAnimationFrame(() => setOn(true));
        observer.disconnect();
      },
      { threshold: 0.1 },
    );

    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <mark
      ref={ref}
      className={`text-highlighter${on ? " is-on" : ""}${className ? ` ${className}` : ""}`}
      style={{
        "--hl": highlightColor,
        "--hl-delay": `${delay}s`,
      }}
    >
      {children}
    </mark>
  );
}
