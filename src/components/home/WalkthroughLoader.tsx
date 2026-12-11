import { useEffect, useRef, useState, type CSSProperties } from "react";

const messages = [
  "Opening the doors",
  "Laying the stone",
  "Placing the furniture",
  "Letting in the light",
];

/** A compositor-friendly welcome layer while the residence renderer prepares. */
export function WalkthroughLoader({
  ready,
  onDone,
}: {
  ready: boolean;
  onDone: () => void;
}) {
  const [message, setMessage] = useState(messages[0]);
  const [showReady, setShowReady] = useState(false);
  const started = useRef(Date.now());

  useEffect(() => {
    if (ready) return;
    let index = 0;
    const timer = window.setInterval(() => {
      index = (index + 1) % messages.length;
      setMessage(messages[index]);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setShowReady(true), Math.max(0, 1000 - (Date.now() - started.current)));
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!showReady) return;
    const timer = window.setTimeout(onDone, 700);
    return () => window.clearTimeout(timer);
  }, [showReady, onDone]);

  return (
    <div className={`walkthrough-loader${showReady ? " is-complete" : ""}`} role="status" aria-live="polite">
      <div className="walkthrough-loader__panel">
        <div className="walkthrough-loader__drawing" aria-hidden="true">
          <span className="loader-sun" />
          <span className="loader-ground" />
          {[0, 1, 2, 3].map((floor) => (
            <span className="loader-floor" style={{ "--floor": floor } as CSSProperties} key={floor}>
              <i /><b /><em />
            </span>
          ))}
          <span className="loader-scan" />
        </div>
        <div className="walkthrough-loader__meta">
          <span className="eyebrow">Preparing the walkthrough</span>
          <strong>eco28 <small>residence</small></strong>
        </div>
        <div className="walkthrough-loader__bar"><span /></div>
        <p>{message}<span aria-hidden="true"> · · ·</span></p>
      </div>
    </div>
  );
}
