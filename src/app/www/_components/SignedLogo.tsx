"use client";

import { useEffect, useRef } from "react";

// The WW monogram, written out the first time it comes into view, as if
// someone were signing it: the left W from left to right, up into the stems,
// round each flower in turn, then the right W from the middle out to the
// right, then a little cheer (www.css). Same drawing as LogoMark; every stroke is measured as length 1
// (pathLength) so the timings in www.css (.ww-sign) are simple fractions.

export function SignedLogo({ size = 96 }: { size?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-signed");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <span className="ww-sign-wrap" style={{ width: size, height: size }}>
      <span className="ww-sign-glow" aria-hidden="true" />
      <svg ref={ref} className="ww-sign" viewBox="40 50 920 900" width={size} height={size} role="img" aria-label="Weddings Weddings">
        <g fill="none" stroke="currentColor" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round">
          {/* left W, written left to right, ending in the swirl at the centre */}
          <path
            className="s s-left"
            pathLength={1}
            d="M 92 330 L 158.5 615 L 225 900 L 301.341405 593.152022 A 26 26 0 0 1 351.953127 593.789073 L 420 900 L 540 620 C 570 545 562 494 500 430"
          />
          {/* right W, drawn backwards: from the centre out to the right */}
          <path
            className="s s-right"
            pathLength={1}
            d="M 908 330 L 841.5 615 L 775 900 L 698.658595 593.152022 A 26 26 0 0 0 648.046873 593.789073 L 580 900 L 519 758 M 481 669 L 460 620 C 430 545 438 494 500 430"
          />
        </g>
        <g className="bouquet" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
          <path className="s s-stems" pathLength={1} d="M 500 418 Q 488 342 500 197 M 496 407 Q 455 327 382 277 M 505 407 Q 552 310 616 267 M 517 386 Q 565 326 624 342 Q 591 393 541 374" />
          <path
            className="s s-f1"
            pathLength={1}
            d="M 324.89 213.57 C 318.68 204.56 321.87 186.37 341.10 184.87 C 366.34 180.86 367.80 198.18 364.10 208.47 C 373.65 194.91 394.27 191.99 402.58 212.08 C 415.67 237.76 397.61 245.36 381.06 244.18 C 390.45 247.61 398.39 263.85 384.03 276.10 C 366.35 293.79 355.23 280.92 352.33 271.35 C 352.45 286.53 337.91 300.60 319.90 289.55 C 294.94 276.84 304.80 260.55 317.62 252.43 C 309.75 254.43 294.47 246.33 298.70 228.78 C 302.43 205.14 318.27 208.850 324.89 213.57 Z"
          />
          <path
            className="s s-f2"
            pathLength={1}
            d="M 482.54 104.54 C 476.88 88.20 487.62 67.24 511.62 72.65 C 543.89 77.29 539.14 98.94 528.33 112.43 C 537.57 106.10 558.33 109.44 560.34 131.29 C 565.31 159.95 545.63 161.89 534.97 158.43 C 552.04 169.98 555.89 194.63 531.96 204.92 C 501.43 221.03 492.03 199.53 493.28 178.95 C 489.53 189.51 470.78 199.01 456.30 182.52 C 435.44 162.25 450.22 149.11 460.88 145.65 C 445.81 145.75 429.84 129.71 441.91 109.39 C 455.73 81.28 474.10 92.05 482.54 104.54 Z"
          />
          <path
            className="s s-f3"
            pathLength={1}
            d="M 641.80 191.34 C 638.06 173.91 647.81 156.48 665.72 162.88 C 690.88 165.60 686.01 184.67 675.18 198.83 C 681.67 193.76 697.94 193.54 700.72 208.78 C 709.05 227.64 693.61 231.97 685.39 231.49 C 700.48 236.49 710.33 253.02 696.37 264.87 C 681.99 284.54 668.42 271.30 662.20 256.66 C 663.87 266.67 655.57 281.52 640.31 276.06 C 618.88 273.75 623.03 257.50 628.82 249.17 C 617.61 259.05 598.75 259.31 595.53 241.64 C 585.88 219.78 603.78 214.76 618.61 216.51 C 608.18 212.71 599.28 197.770 611.90 187.06 C 624.90 169.28 637.16 181.25 641.80 191.34 Z"
          />
          <circle className="dot d1" cx="348" cy="238" r="10" fill="currentColor" stroke="none" />
          <circle className="dot d2" cx="500" cy="140" r="10" fill="currentColor" stroke="none" />
          <circle className="dot d3" cx="652" cy="224" r="10" fill="currentColor" stroke="none" />
        </g>
      </svg>
    </span>
  );
}
