"use client";

import { useEffect, useRef } from "react";

// A living picture for each coloured band of the landing page, each one a
// different part of a garden wedding:
//
//   meadow   grass and wild flowers along the bottom, leaning away from the
//            pointer; pollen by day, fireflies on the dark bands
//   festoon  strings of lights and bunting draped across the top, swinging a
//            little when the pointer brushes past
//   petals   petals drifting down, nudged aside by the pointer
//   butterflies  a pair of butterflies wandering together, curious about the
//            pointer (the hero: the quietest of the lot)
//   lanterns sky lanterns rising (dark band) or dandelion seeds (light band);
//            no pointer at all, so it sits quietly behind the closing words
//
// Behind each, a soft glow as if the sun or moon is just out of shot.
//
// `tone` is the band's colour in the day look. The night look swaps the light
// and dark bands round, so the picture swaps its palette to match. Drawn only
// while on screen; one still frame for people who ask for reduced motion.

type Tone = "dark" | "light";
export type SceneVariant = "meadow" | "petals" | "festoon" | "lanterns" | "butterflies";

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
    glow: "rgba(214, 232, 216, 0.26)",
    core: "rgba(240, 246, 238, 0.24)",
    ground: "rgba(10, 16, 12, 0.55)",
    wire: "rgba(10, 14, 11, 0.85)",
    bunting: ["#8f5a66", "#9c8650", "#5d7a62", "#6f5d86", "#a0705a"],
    bulb: "#ffe0a0",
    lit: true,
    wings: ["#e9d7a8", "#cbb6e6"],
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
    glow: "rgba(255, 226, 160, 0.5)",
    core: "rgba(255, 246, 222, 0.75)",
    ground: "rgba(236, 231, 220, 0)",
    wire: "rgba(60, 64, 54, 0.55)",
    bunting: ["#d4899a", "#e0b84f", "#8fb59a", "#a8a0d4", "#e9a07a", "#f5efe2"],
    bulb: "#fffaf0",
    lit: false,
    wings: ["#d4899a", "#e0b84f"],
  },
} as const;
type Pal = (typeof PALETTE)[Tone];

type Blade = { x: number; h: number; w: number; layer: number; colour: number; phase: number; lean: number; b: number; v: number; flower: number; petals: number };
type Speck = { x: number; y: number; r: number; vx: number; vy: number; phase: number; a: number; spin: number; rot: number; colour: number; depth: number };
type Hang = { u: number; kind: "bulb" | "flag"; colour: number; a: number; v: number; len: number };
type Fly = { x: number; y: number; vx: number; vy: number; phase: number; size: number };
type Swag = { x0: number; x1: number; y0: number; y1: number; sag: number; phase: number; hangs: Hang[] };

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sprite(size: number, paint: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  paint(cv.getContext("2d")!, size);
  return cv;
}

export function Meadow({
  tone,
  variant = "meadow",
  height = 190,
  seed = 7,
  glowAt = "12% -20%",
  glow = true,
}: {
  tone: Tone;
  variant?: SceneVariant;
  height?: number;
  seed?: number;
  /** where the sun or moon sits, just out of shot (CSS position) */
  glowAt?: string;
  glow?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    const site = canvas.closest<HTMLElement>(".ww-site");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const interactive = variant !== "lanterns";

    let W = 0;
    let H = 0;
    let dpr = 1;
    let blades: Blade[] = [];
    let specks: Speck[] = [];
    let swags: Swag[] = [];
    let flies: Fly[] = [];
    let pal: Pal = PALETTE[tone];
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
      swags = [];
      flies =
        variant === "butterflies"
          ? [0, 1].map((i) => ({ x: W * (0.62 + i * 0.05), y: H * (0.3 + i * 0.06), vx: 0, vy: 0, phase: rnd() * 6, size: i ? 0.9 : 1 }))
          : [];

      if (variant === "meadow") {
        const field = Math.min(height * (W < 600 ? 0.7 : 1), H * 0.5);
        // back to front: short and pale, then taller and richer
        const counts = [W / 3.8, W / 3.4, W / 4.2];
        counts.forEach((n, layer) => {
          for (let i = 0; i < n; i++) {
            const tall = 0.45 + layer * 0.22;
            // a short strip (the start page) is the quiet version: fewer flowers and specks
            const quiet = height < 100 ? 0.45 : 1;
            const flower = layer > 0 && rnd() < (layer === 2 ? 0.04 : 0.02) * quiet ? 1 + Math.floor(rnd() * 5) : 0;
            blades.push({
              x: rnd() * (W + 40) - 20,
              // uneven tops: mostly mid-height, the odd tall wisp
              h: field * tall * (0.38 + rnd() * 0.8) * (rnd() < 0.08 ? 1.35 : 1) * (flower ? 1.15 : 1),
              w: 2 + layer * 1.1 + rnd() * 2,
              layer,
              colour: Math.floor(rnd() * pal.layers[layer].length),
              phase: rnd() * Math.PI * 2,
              lean: (rnd() - 0.5) * 0.3,
              b: 0,
              v: 0,
              flower,
              petals: 5 + Math.floor(rnd() * 3),
            });
          }
        });
      }

      if (variant === "festoon") {
        // two strings, draped between pegs along the top: lights on the back
        // one, bunting on the front one
        const strings = [
          { y: 8, sag: Math.min(90, H * 0.12), span: W < 600 ? W / 1.6 : W / 3.2, kind: "bulb" as const, gap: 38 },
          { y: -6, sag: Math.min(70, H * 0.09), span: W < 600 ? W / 1.3 : W / 2.4, kind: "flag" as const, gap: 30 },
        ];
        strings.forEach((st, si) => {
          const offset = -rnd() * st.span * 0.6;
          for (let x = offset; x < W + 20; x += st.span) {
            const x0 = x;
            const x1 = x + st.span;
            const swagLen = st.span + st.sag;
            const n = Math.max(3, Math.floor(swagLen / st.gap));
            const hangs: Hang[] = [];
            for (let i = 1; i < n; i++) {
              hangs.push({
                u: i / n,
                kind: st.kind,
                colour: Math.floor(rnd() * 6),
                a: 0,
                v: 0,
                len: st.kind === "bulb" ? 7 + rnd() * 6 : 0,
              });
            }
            swags.push({ x0, x1, y0: st.y + (si ? rnd() * 6 : rnd() * 10), y1: st.y + rnd() * 10, sag: st.sag * (0.85 + rnd() * 0.3), phase: rnd() * 6, hangs });
          }
        });
      }

      const nSpecks = Math.round(
        Math.min(
          70,
          variant === "petals" ? W / 34 : variant === "butterflies" ? W / 110 : variant === "lanterns" ? W / 52 : variant === "festoon" ? W / 46 : W / (height < 100 ? 70 : 22)
        )
      );
      specks = Array.from({ length: nSpecks }, () => {
        const depth = rnd();
        return {
          x: rnd() * W,
          y: variant === "meadow" ? H - rnd() * Math.min(H, height * 2.2) : rnd() * H,
          r:
            variant === "petals"
              ? 4.5 + rnd() * 4
              : variant === "lanterns"
                ? 6 + depth * 12
                : 0.8 + rnd() * 1.8,
          vx: (rnd() - 0.5) * 0.25,
          vy:
            variant === "petals"
              ? 0.25 + rnd() * 0.35
              : variant === "lanterns"
                ? -(0.12 + depth * 0.28)
                : -(0.08 + rnd() * 0.22),
          phase: rnd() * Math.PI * 2,
          a: 0.35 + rnd() * 0.6,
          spin: (rnd() - 0.5) * 0.03,
          rot: rnd() * Math.PI,
          colour: Math.floor(rnd() * 5),
          depth,
        };
      });
    };

    // pre-drawn pictures for the small things, redrawn when the palette changes
    let dot: HTMLCanvasElement | null = null;
    let halo: HTMLCanvasElement | null = null;
    let lantern: HTMLCanvasElement | null = null;
    let seedHead: HTMLCanvasElement | null = null;
    const makeSprites = () => {
      const [r, g, b] = pal.speck;
      dot = sprite(32, (c) => {
        const grd = c.createRadialGradient(16, 16, 0, 16, 16, 16);
        grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
        grd.addColorStop(0.25, `rgba(${r},${g},${b},0.75)`);
        grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
        c.fillStyle = grd;
        c.fillRect(0, 0, 32, 32);
      });
      halo = sprite(64, (c) => {
        const grd = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        grd.addColorStop(0, "rgba(255, 214, 140, 0.55)");
        grd.addColorStop(0.4, "rgba(255, 200, 120, 0.16)");
        grd.addColorStop(1, "rgba(255, 200, 120, 0)");
        c.fillStyle = grd;
        c.fillRect(0, 0, 64, 64);
      });
      lantern = sprite(64, (c) => {
        // a warm glow, then the paper body lit from the flame below
        const glow = c.createRadialGradient(32, 36, 0, 32, 36, 32);
        glow.addColorStop(0, "rgba(255, 190, 110, 0.5)");
        glow.addColorStop(1, "rgba(255, 170, 90, 0)");
        c.fillStyle = glow;
        c.fillRect(0, 0, 64, 64);
        const body = c.createLinearGradient(0, 22, 0, 46);
        body.addColorStop(0, "#f7b467");
        body.addColorStop(1, "#ffe7b0");
        c.fillStyle = body;
        c.beginPath();
        c.moveTo(25, 22);
        c.quadraticCurveTo(32, 19, 39, 22);
        c.lineTo(37.5, 44);
        c.quadraticCurveTo(32, 46, 26.5, 44);
        c.closePath();
        c.fill();
        c.fillStyle = "rgba(255, 255, 230, 0.95)";
        c.beginPath();
        c.ellipse(32, 42, 3, 1.6, 0, 0, Math.PI * 2);
        c.fill();
      });
      seedHead = sprite(64, (c) => {
        // a dandelion seed: a fine parasol of threads over a short stalk
        c.strokeStyle = "rgba(92, 98, 84, 0.55)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(32, 30);
        c.lineTo(32, 50);
        c.stroke();
        c.strokeStyle = "rgba(128, 126, 108, 0.62)";
        for (let i = 0; i < 14; i++) {
          const a = Math.PI + (i / 13) * Math.PI;
          c.beginPath();
          c.moveTo(32, 30);
          c.lineTo(32 + Math.cos(a) * 18, 30 + Math.sin(a) * 15);
          c.stroke();
        }
        c.fillStyle = "rgba(120, 112, 90, 0.8)";
        c.beginPath();
        c.ellipse(32, 51, 1.4, 2.6, 0, 0, Math.PI * 2);
        c.fill();
      });
    };

    const setPalette = () => {
      pal = PALETTE[effective()];
      makeSprites();
      glowRef.current?.style.setProperty("--glow", pal.glow);
      glowRef.current?.style.setProperty("--core", pal.core);
    };

    let t = 0;
    let gust = 0;

    const drawMeadow = () => {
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
            // a gentle breeze rolling across the field
            const wind = Math.sin(t * 0.014 - bl.x * 0.006 + bl.phase * 0.3) * 0.05 + gust * 0.06;
            // the pointer parts the grass, and a flick carries through it
            let push = 0;
            if (pointer.on) {
              const dx = bl.x - pointer.x;
              const dy = H - bl.h * 0.6 - pointer.y;
              const d = Math.hypot(dx, dy * 0.6);
              const reach = 150 + layer * 30;
              if (d < reach) {
                const f = 1 - d / reach;
                push = Math.sign(dx || 1) * f * f * 0.76 + pointer.vx * 0.01 * f;
              }
            }
            const target = bl.lean + wind + push;
            bl.v += (target - bl.b) * 0.05;
            bl.v *= 0.86;
            bl.b += bl.v;
            const bend = Math.max(-1.1, Math.min(1.1, bl.b));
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
        // flowers sit in their own layer, so nearer grass passes in front
        for (const { x, y, b } of heads) {
          if (b.layer !== layer) continue;
          const size = 3.2 + layer * 1.6;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(b.b * 0.8 + t * 0.0015);
          ctx.fillStyle = pal.flowers[(b.flower - 1) % pal.flowers.length];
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
    };

    const drawFestoon = () => {
      for (const sw of swags) {
        // the whole string breathes a little
        const bob = Math.sin(t * 0.012 + sw.phase) * 2.5;
        const sag = sw.sag + bob;
        const at = (u: number) => {
          const x = sw.x0 + (sw.x1 - sw.x0) * u;
          const y = sw.y0 + (sw.y1 - sw.y0) * u + sag * 4 * u * (1 - u);
          return [x, y] as const;
        };
        ctx.strokeStyle = pal.wire;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(sw.x0, sw.y0);
        ctx.quadraticCurveTo((sw.x0 + sw.x1) / 2, (sw.y0 + sw.y1) / 2 + sag * 2, sw.x1, sw.y1);
        ctx.stroke();

        for (const h of sw.hangs) {
          const [x, y] = at(h.u);
          const idle = Math.sin(t * 0.016 + x * 0.01 + sw.phase) * 0.05;
          let push = 0;
          if (pointer.on) {
            const d = Math.hypot(x - pointer.x, y + 14 - pointer.y);
            if (d < 120) {
              const f = 1 - d / 120;
              push = pointer.vx * 0.017 * f + Math.sign(x - pointer.x || 1) * f * 0.2;
            }
          }
          h.v += (idle + push - h.a) * 0.04;
          h.v *= 0.93;
          h.a += h.v;
          const a = Math.max(-0.9, Math.min(0.9, h.a));
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a);
          if (h.kind === "bulb") {
            ctx.strokeStyle = pal.wire;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, h.len);
            ctx.stroke();
            ctx.fillStyle = pal.wire;
            ctx.fillRect(-2, h.len - 1, 4, 4);
            if (pal.lit && halo) {
              const flick = 0.85 + Math.sin(t * 0.05 + h.u * 40) * 0.08;
              ctx.globalAlpha = flick;
              ctx.drawImage(halo, -30, h.len + 7 - 30, 60, 60);
              ctx.globalAlpha = 1;
            }
            ctx.fillStyle = pal.bulb;
            ctx.globalAlpha = pal.lit ? 1 : 0.85;
            ctx.beginPath();
            ctx.ellipse(0, h.len + 8, 4.2, 5.4, 0, 0, Math.PI * 2);
            ctx.fill();
            if (!pal.lit) {
              ctx.strokeStyle = "rgba(60, 64, 54, 0.35)";
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          } else {
            const cols = pal.bunting;
            ctx.fillStyle = cols[h.colour % cols.length];
            ctx.beginPath();
            ctx.moveTo(-8, 0);
            ctx.lineTo(8, 0);
            ctx.lineTo(0, 19);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      }
    };

    const drawFlies = () => {
      const [lead, mate] = flies;
      if (!lead) return;
      // the leader wanders a slow loop over the band; the other keeps close,
      // circling it. Both come over to look when the pointer settles nearby.
      let tx = W * (0.55 + Math.sin(t * 0.0021) * 0.32 + Math.sin(t * 0.0047 + 1) * 0.08);
      let ty = H * (0.42 + Math.sin(t * 0.0033 + 2) * 0.26 + Math.cos(t * 0.0061) * 0.06);
      if (pointer.on) {
        const d = Math.hypot(pointer.x - lead.x, pointer.y - lead.y);
        if (d < 260) {
          tx = pointer.x + Math.cos(t * 0.02) * 46;
          ty = pointer.y - 30 + Math.sin(t * 0.026) * 26;
        }
      }
      const steer = (f: Fly, x: number, y: number, k: number) => {
        f.vx += (x - f.x) * k + Math.sin(t * 0.09 + f.phase) * 0.06;
        f.vy += (y - f.y) * k + Math.cos(t * 0.11 + f.phase) * 0.08;
        f.vx *= 0.955;
        f.vy *= 0.955;
        f.x += f.vx;
        f.y += f.vy;
      };
      steer(lead, tx, ty, 0.0016);
      steer(mate, lead.x + Math.cos(t * 0.03) * 34, lead.y + Math.sin(t * 0.037) * 22, 0.004);
      flies.forEach((f, i) => {
        const flap = Math.sin(t * 0.32 + f.phase);
        const open = 0.18 + 0.82 * Math.abs(flap);
        const s = f.size * (W < 600 ? 0.8 : 1);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(Math.max(-0.5, Math.min(0.5, f.vx * 0.25)));
        if (pal.lit && halo) {
          ctx.globalAlpha = 0.5;
          ctx.drawImage(halo, -26, -26, 52, 52);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = pal.wings[i % pal.wings.length];
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side * open, 1);
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.ellipse(6.5 * s, -4.5 * s, 7 * s, 5.2 * s, -0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.ellipse(4.6 * s, 3.8 * s, 4.4 * s, 3.4 * s, 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pal.lit ? "rgba(255, 246, 220, 0.8)" : "rgba(50, 44, 40, 0.75)";
        ctx.lineWidth = 1.6 * s;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, -5 * s);
        ctx.lineTo(0, 5 * s);
        ctx.stroke();
        ctx.restore();
      });
    };

    const drawSpecks = () => {
      for (const s of specks) {
        s.phase += 0.02;
        if (variant === "lanterns") {
          // rise slowly, swaying, and fade near the top
          s.x += Math.sin(s.phase * 0.5) * 0.15 + 0.05;
          s.y += s.vy;
          if (s.y < -30) {
            s.y = H + 20 + Math.random() * 60;
            s.x = Math.random() * W;
          }
          const fade = Math.min(1, s.y / (H * 0.35)) * Math.min(1, (H + 20 - s.y) / 60);
          ctx.globalAlpha = Math.max(0, fade) * (0.45 + s.depth * 0.55);
          if (pal.lit && lantern) {
            const size = s.r * 3.4;
            ctx.drawImage(lantern, s.x - size / 2, s.y - size / 2, size, size);
          } else if (seedHead) {
            const size = s.r * 2.6;
            ctx.save();
            ctx.translate(s.x, s.y);
            ctx.rotate(Math.sin(s.phase * 0.7) * 0.25);
            ctx.drawImage(seedHead, -size / 2, -size / 2, size, size);
            ctx.restore();
          }
          continue;
        }
        s.x += s.vx + Math.sin(s.phase) * 0.2 + gust * (variant === "petals" ? 0.4 : 0.08);
        s.y += s.vy;
        s.rot += s.spin + gust * 0.006;
        if (pointer.on) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 90 && d > 0.1) {
            s.x += (dx / d) * (90 - d) * 0.034;
            s.y += (dy / d) * (90 - d) * 0.034;
          }
        }
        if (variant === "petals") {
          if (s.y > H + 10) {
            s.y = -10;
            s.x = Math.random() * W;
          }
        } else if (variant === "festoon" || variant === "butterflies") {
          if (s.y < 0) {
            s.y = H;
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
        } else if (dot) {
          ctx.globalAlpha = s.a * (0.55 + Math.sin(s.phase * 2.3) * 0.45);
          const size = s.r * 9;
          ctx.drawImage(dot, s.x - size / 2, s.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      t += 1;
      gust = Math.sin(t * 0.004) * 0.5 + Math.sin(t * 0.011 + 1.3) * 0.3;
      if (variant === "meadow") drawMeadow();
      if (variant === "festoon") drawFestoon();
      if (variant === "butterflies") drawFlies();
      drawSpecks();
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
    // let the picture settle before the first frame is seen
    for (let i = 0; i < 60; i++) draw();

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
      glowRef.current?.style.setProperty("--gs", `${((x / W - 0.5) * 24).toFixed(1)}px`);
    };
    const leave = () => {
      pointer.on = false;
    };
    if (interactive) {
      host.addEventListener("pointermove", move);
      host.addEventListener("pointerleave", leave);
    }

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
      {glow && <div ref={glowRef} className="ww-glow" style={{ "--glow-at": glowAt } as React.CSSProperties} aria-hidden="true" />}
      <canvas ref={canvasRef} className="ww-meadow" aria-hidden="true" />
    </>
  );
}
