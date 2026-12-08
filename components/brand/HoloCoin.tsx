"use client";

import { forwardRef, useId, useImperativeHandle, useRef } from "react";

/**
 * Moeda holográfica do FinAgent: borda serrilhada de velas, quatro candles
 * subindo no centro e um brilho que atravessa a face. Desenho em SVG, leve o
 * bastante para ficar num botão. `spin()` gira a moeda em 3D.
 */
export type HoloCoinHandle = { spin: () => void };

const RIM = Array.from({ length: 40 }, (_, i) => i);
const CANDLES = [
  { x: -19, y0: 4, y1: 15, w0: -1, w1: 19, up: false },
  { x: -7, y0: -4, y1: 10, w0: -9, w1: 14, up: true },
  { x: 5, y0: -11, y1: 4, w0: -16, w1: 8, up: true },
  { x: 17, y0: -20, y1: -2, w0: -25, w1: 3, up: true },
];

export const HoloCoin = forwardRef<HoloCoinHandle, { size?: number; className?: string; idle?: boolean }>(
  function HoloCoin({ size = 56, className, idle = true }, ref) {
    const spinRef = useRef<HTMLSpanElement>(null);
    const uid = useId().replace(/:/g, "");
    const g = `hc-g-${uid}`, face = `hc-f-${uid}`, sheen = `hc-s-${uid}`, clip = `hc-c-${uid}`;

    useImperativeHandle(ref, () => ({
      spin() {
        const el = spinRef.current;
        if (!el || !el.animate) return;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off") return;
        el.animate(
          [
            { transform: "rotateY(0deg) scale(1)" },
            { transform: "rotateY(380deg) scale(1.12)", offset: 0.55 },
            { transform: "rotateY(720deg) scale(1)" },
          ],
          { duration: 820, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }
        );
      },
    }));

    return (
      <span className={`holo-coin${idle ? " is-idle" : ""}${className ? " " + className : ""}`} style={{ width: size, height: size }} aria-hidden="true">
        <span ref={spinRef} className="holo-coin-spin">
          <svg viewBox="-50 -50 100 100" width={size} height={size}>
            <defs>
              <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#d9e2ee" />
                <stop offset=".35" stopColor="#69c1ff" />
                <stop offset=".7" stopColor="#3aa0ff" />
                <stop offset="1" stopColor="#1d5bd8" />
              </linearGradient>
              <radialGradient id={face} cx=".38" cy=".32" r=".8">
                <stop offset="0" stopColor="#163a72" />
                <stop offset=".6" stopColor="#0a1a38" />
                <stop offset="1" stopColor="#050d1e" />
              </radialGradient>
              <linearGradient id={sheen} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0" />
                <stop offset=".5" stopColor="#d9e2ee" stopOpacity=".55" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <clipPath id={clip}><circle r="46" /></clipPath>
            </defs>
            <circle r="47" fill={`url(#${face})`} stroke={`url(#${g})`} strokeWidth="2.4" />
            <g className="holo-coin-rim" fill={`url(#${g})`}>
              {RIM.map((i) => (
                <rect key={i} x="-1.3" y={-44} width="2.6" height={i % 5 === 0 ? 6.5 : 4} rx=".6" transform={`rotate(${i * 9})`} opacity={i % 5 === 0 ? 1 : 0.7} />
              ))}
            </g>
            <circle r="35.5" fill="none" stroke={`url(#${g})`} strokeWidth="1" opacity=".7" />
            <g strokeLinecap="round">
              {CANDLES.map((c) => (
                <g key={c.x}>
                  <line x1={c.x} x2={c.x} y1={c.w0} y2={c.w1} stroke="#d9e2ee" strokeWidth="1.4" opacity=".85" />
                  <rect x={c.x - 4} y={c.y0} width="8" height={c.y1 - c.y0} rx="1.2" fill={c.up ? `url(#${g})` : "#1d5bd8"} stroke={c.up ? "none" : "#69c1ff"} strokeWidth="1" />
                </g>
              ))}
              <circle cx="17" cy="-27.5" r="2.2" fill="#3ccf7a" className="holo-coin-tick" />
            </g>
            <g clipPath={`url(#${clip})`}>
              <rect className="holo-coin-sheen" x="-90" y="-60" width="40" height="120" fill={`url(#${sheen})`} transform="rotate(20)" />
            </g>
          </svg>
        </span>
      </span>
    );
  }
);
