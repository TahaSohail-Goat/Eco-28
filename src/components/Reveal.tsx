import { m, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { lightweightMotion } from "../hooks/graphicsBudget";
import { enterOnScreen } from "../hooks/enterOnScreen";

type Props = { children: ReactNode; className?: string };

/** Phones: the same rise-in, run by CSS rather than by script on every frame. */
function CompositorReveal({ children, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => enterOnScreen([ref.current!], "rise"), []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

export function Reveal({ children, className = "" }: Props) {
  const reduced = useReducedMotion();
  if (lightweightMotion) return <CompositorReveal className={className}>{children}</CompositorReveal>;
  return (
    <m.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 36 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </m.div>
  );
}
