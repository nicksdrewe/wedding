"use client";

import { useEffect, useRef } from "react";

// A strip of meadow along the bottom of a coloured band: grass and wild
// flowers that sway in a breeze and lean away from the pointer, light falling
// through from above, and specks drifting in it (pollen by day, fireflies on
// the dark bands). The "petals" variant drops the grass and lets petals fall.
//
// `tone` is the band's colour in the day look. The night look swaps the light
// and dark bands round, so the meadow swaps its palette to match.
//
// One canvas per band, drawn only while it's on screen. A single still frame
// for people who ask for reduced motion.

type Tone = "dark" | "light";
type Variant = "meadow" | "petals";

const PALETTE = {
  dark: {
    layers: [
      ["#17241b", "#1b2a1f"],
      ["#233628", "#29402f", "#2e4734"],
      ["#355239", "#3f6045", "#4c6b52", "#5a7d5f"],
    ],
    flowers: ["#c98a98", "#d8b562", "#efe6d2", "#b596c4"],
    centre: "#d8b562",
    speck: [255, 227, 163],
    rays: "rgba(196, 226, 200, 0.09)",
    ground: "rgba(10, 16, 12, 0.55)",
  },
  light: {
    layers: [
      ["#c8d4bb", "#bfcdb2"],
      ["#a5bf9f", "#99b593", "#8fae8f"],
      ["#7c9e7f", "#6d9172", "#5e8464", "#4c6b52"],
    ],
    flowers: ["#d4899a", "#e0b84f", "#fffaf0", "#a57ab0", "#e9a07a"],
    centre: "#e0b84f",
    speck: [226, 178, 74],
    rays: "rgba(255, 244, 214, 0.5)",
    ground: "rgba(236, 231, 220, 0)",
  },
} as const;

type Blade = { x: number; h: number; w: number; layer: number; colour: number; phase: number; lean: number; b: number; v: number; flower: number; petals: number };
type Speck = { x: number; y: number; r: number; vx: number; vy: number; phase: number; a: number; spin: number; rot: number; colour: number };

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function Meadow({ tone, variant = "meadow", height = 190, seed = 7 }: { tone: Tone; variant?: Variant; height?: number; seed?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const raysRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    const site = canvas.closest<HTMLElement>(".ww-site");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let blades: Blade[] = [];
    let specks: Speck[] = [];
    let pal: (typeof PALETTE)[Tone] = PALETTE[tone];
    const pointer = { x: -9999, y: -9999, vx: 0, on: false };

    const effective = (): Tone => (site?.dataset.sky === "night" ? (tone === "dark" ? "light" : "dark") : tone);

    const build = () => {
      const r = host.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      const rnd = rand(seed);
      blades = [];
      if (variant === "meadow") {
        const field = Math.min(height * (W < 600 ? 0.7 : 1), H * 0.5);
        // back to front: short and pale, then taller and richer
        const counts = [W / 5, W / 4.5, W / 5.5];
        counts.forEach((n, layer) => {
          for (let i = 0; i < n; i++) {
            const tall = 0.45 + layer * 0.22;
            const flower = layer > 0 && rnd() < (layer === 2 ? 0.05 : 0.025) ? 1 + Math.floor(rnd() * 5) : 0;
            blades.push({
              x: rnd() * (W + 40) - 20,
              // uneven tops: mostly mid-height, the odd tall wisp
              h: field * tall * (0.38 + rnd() * 0.8) * (rnd() < 0.08 ? 1.35 : 1) * (flower ? 1.15 : 1),
              w: 2 + layer * 1.1 + rnd() * 2,
              layer,
              colour: Math.floor(rnd() * pal.layers[layer].length),
              phase: rnd() * Math.PI * 2,
              lean: (rnd() - 0.5) * 0.35,
              b: 0,
              v: 0,
              flower,
              petals: 5 + Math.floor(rnd() * 3),
            });
          }
        });
      }
      const nSpecks = Math.round(Math.min(70, W / (variant === "petals" ? 34 : 22)));
      specks = Array.from({ length: nSpecks }, () => ({
        x: rnd() * W,
        y: variant === "petals" ? rnd() * H : H - rnd() * Math.min(H, height * 2.2),
        r: variant === "petals" ? 4.5 + rnd() * 4 : 0.8 + rnd() * 1.8,
        vx: (rnd() - 0.5) * 0.25,
        vy: variant === "petals" ? 0.25 + rnd() * 0.35 : -(0.08 + rnd() * 0.22),
        phase: rnd() * Math.PI * 2,
        a: 0.35 + rnd() * 0.6,
        spin: (rnd() - 0.5) * 0.03,
        rot: rnd() * Math.PI,
        colour: Math.floor(rnd() * 5),
      }));
    };

    // a soft round sprite for the specks, drawn once per palette
    let sprite: HTMLCanvasElement | null = null;
    const makeSprite = () => {
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = 32;
      const s = sprite.getContext("2d")!;
      const [r, g, b] = pal.speck;
      const grd = s.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grd.addColorStop(0.25, `rgba(${r},${g},${b},0.75)`);
      grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
      s.fillStyle = grd;
      s.fillRect(0, 0, 32, 32);
    };

    const setPalette = () => {
      const t = effective();
      pal = PALETTE[t];
      makeSprite();
      if (raysRef.current) raysRef.current.style.setProperty("--ray", pal.rays);
    };

    let t = 0;
    let gust = 0;
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      t += 1;
      // a breeze that swells and drops
      gust = Math.sin(t * 0.004) * 0.5 + Math.sin(t * 0.011 + 1.3) * 0.3;

      if (variant === "meadow") {
        // soft ground shadow
        const g = ctx.createLinearGradient(0, H - height * 0.6, 0, H);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, pal.ground);
        ctx.fillStyle = g;
        ctx.fillRect(0, H - height * 0.6, W, height * 0.6);

        const heads: { x: number; y: number; b: Blade }[] = [];
        for (let layer = 0; layer < 3; layer++) {
          const cols = pal.layers[layer];
          for (let c = 0; c < cols.length; c++) {
            ctx.beginPath();
            for (const bl of blades) {
              if (bl.layer !== layer || bl.colour % cols.length !== c) continue;
              // wind, rolling across the field from left to right
              const wind = Math.sin(t * 0.018 - bl.x * 0.006 + bl.phase * 0.3) * 0.16 + gust * 0.22;
              // the pointer pushes blades aside, and a flick of the pointer carries through them
              let push = 0;
              if (pointer.on) {
                const dx = bl.x - pointer.x;
                const dy = H - bl.h * 0.6 - pointer.y;
                const d = Math.hypot(dx, dy * 0.6);
                const reach = 150 + layer * 30;
                if (d < reach) {
                  const f = 1 - d / reach;
                  push = Math.sign(dx || 1) * f * f * 0.9 + pointer.vx * 0.012 * f;
                }
              }
              const target = bl.lean + wind + push;
              bl.v += (target - bl.b) * 0.05;
              bl.v *= 0.86;
              bl.b += bl.v;
              const bend = Math.max(-1.2, Math.min(1.2, bl.b));
              const base = H + 2;
              const tipX = bl.x + Math.sin(bend) * bl.h;
              const tipY = base - Math.cos(bend) * bl.h * (1 - Math.abs(bend) * 0.12);
              const midX = bl.x + Math.sin(bend * 0.45) * bl.h * 0.5;
              const midY = base - bl.h * 0.52;
              ctx.moveTo(bl.x - bl.w, base);
              ctx.quadraticCurveTo(midX - bl.w * 0.5, midY, tipX, tipY);
              ctx.quadraticCurveTo(midX + bl.w * 0.5, midY, bl.x + bl.w, base);
              ctx.closePath();
              if (bl.flower) heads.push({ x: tipX, y: tipY, b: bl });
            }
            ctx.fillStyle = cols[c];
            ctx.fill();
          }
          // flowers sit with their own layer, so nearer grass passes in front
          for (const { x, y, b } of heads.filter((h) => h.b.layer === layer)) {
            const size = 3.2 + layer * 1.6;
            const col = pal.flowers[(b.flower - 1) % pal.flowers.length];
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(b.b * 0.8 + t * 0.002);
            ctx.fillStyle = col;
            for (let p = 0; p < b.petals; p++) {
              ctx.rotate((Math.PI * 2) / b.petals);
              ctx.beginPath();
              ctx.ellipse(size * 0.9, 0, size * 0.85, size * 0.45, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = pal.centre;
            ctx.beginPath();
            ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // specks: pollen, fireflies or petals
      for (const s of specks) {
        s.phase += 0.02;
        s.x += s.vx + Math.sin(s.phase) * 0.25 + gust * (variant === "petals" ? 0.6 : 0.15);
        s.y += s.vy;
        s.rot += s.spin + gust * 0.01;
        if (pointer.on) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 90 && d > 0.1) {
            s.x += (dx / d) * (90 - d) * 0.04;
            s.y += (dy / d) * (90 - d) * 0.04;
          }
        }
        if (variant === "petals") {
          if (s.y > H + 10) {
            s.y = -10;
            s.x = Math.random() * W;
          }
        } else if (s.y < H - Math.min(H, height * 2.4)) {
          s.y = H - Math.random() * 20;
          s.x = Math.random() * W;
        }
        if (s.x < -10) s.x = W + 10;
        if (s.x > W + 10) s.x = -10;
        if (variant === "petals") {
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.scale(1, 0.55 + Math.sin(s.phase * 1.4) * 0.35);
          ctx.globalAlpha = 0.55 * s.a + 0.25;
          ctx.fillStyle = pal.flowers[s.colour % pal.flowers.length];
          ctx.beginPath();
          ctx.ellipse(0, 0, s.r, s.r * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (sprite) {
          const flicker = 0.55 + Math.sin(s.phase * 2.3) * 0.45;
          ctx.globalAlpha = s.a * flicker;
          const size = s.r * 9;
          ctx.drawImage(sprite, s.x - size / 2, s.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
      pointer.vx *= 0.9;
    };

    let raf = 0;
    let visible = false;
    const loop = () => {
      draw();
      raf = visible ? requestAnimationFrame(loop) : 0;
    };
    const start = () => {
      if (still) return draw();
      if (!raf && visible) raf = requestAnimationFrame(loop);
    };

    build();
    setPalette();
    draw();

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
    });
    io.observe(host);
    const ro = new ResizeObserver(() => {
      build();
      draw();
    });
    ro.observe(host);
    const mo = new MutationObserver(() => {
      setPalette();
      draw();
    });
    if (site) mo.observe(site, { attributes: true, attributeFilter: ["data-sky"] });

    let lastX = 0;
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      pointer.vx = Math.max(-40, Math.min(40, x - lastX));
      lastX = x;
      pointer.x = x;
      pointer.y = e.clientY - r.top;
      pointer.on = true;
      if (raysRef.current) raysRef.current.style.setProperty("--rx", `${(x / W - 0.5) * 6}deg`);
    };
    const leave = () => {
      pointer.on = false;
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, [tone, variant, height, seed]);

  return (
    <>
      <div ref={raysRef} className="ww-rays" aria-hidden="true" />
      <canvas ref={canvasRef} className="ww-meadow" aria-hidden="true" />
    </>
  );
}
