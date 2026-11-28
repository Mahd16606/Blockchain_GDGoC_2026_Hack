"use client";

import * as React from "react";

interface MeshNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isBlock: boolean;
  size: number;
}

interface DataPulse {
  fromIdx: number;
  toIdx: number;
  t: number;
  speed: number;
  color: "red" | "emerald";
}

interface BlockRipple {
  x: number;
  y: number;
  startTime: number;
  duration: number;
  color: "red" | "emerald";
  baseSize: number;
}

const EDGE_DISTANCE = 155;
const EDGE_BREAK_DISTANCE = 190;
const POINTER_RADIUS = 170;
const BOUNDS_MARGIN = 24;
const RIPPLE_DURATION_MS = 500;

const COLORS = {
  red: { r: 232, g: 65, b: 66 }, // #E84142 Avalanche Red
  emerald: { r: 16, g: 185, b: 129 }, // #10B981 Emerald
};

function drawRoundedSquare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  radius: number
) {
  const half = size / 2;
  const x = cx - half;
  const y = cy - half;
  const r = Math.min(radius, half);

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + size - r, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + r);
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x + r, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createNodes(width: number, height: number): MeshNode[] {
  const isSmallMobile = width < 640;
  const isMobile = width < 768;
  const count = isSmallMobile ? 14 : isMobile ? 18 : 32;
  const cols = isSmallMobile ? 3 : isMobile ? 4 : 8;
  const rows = Math.ceil(count / cols);
  const cellW = width / cols;
  const cellH = height / rows;

  const nodes: MeshNode[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);

    // Stratified jittered placement for balanced coverage with natural 155px clusters
    const x = Math.min(
      width - 12,
      Math.max(12, (col + 0.06 + Math.random() * 0.88) * cellW)
    );
    const y = Math.min(
      height - 12,
      Math.max(12, (row + 0.06 + Math.random() * 0.88) * cellH)
    );

    const speed = 0.12 + Math.random() * 0.16; // 0.12–0.28 px/frame
    const angle = Math.random() * Math.PI * 2;
    const isBlock = i % 4 === 1; // ~25% crisp outlined block hubs, ~75% GPU nodes

    nodes.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      isBlock,
      size: isBlock
        ? 6.5 + Math.random() * 1.5 // 6.5px–8px rounded square
        : 1.5 + Math.random() * 1.0, // 1.5px–2.5px circular radius
    });
  }

  return nodes;
}

function pickActiveEdge(
  nodes: MeshNode[],
  preferredStartIdx?: number,
  avoidPair?: Set<string>
): [number, number] | null {
  const candidates: Array<{ from: number; to: number; weight: number }> = [];

  if (preferredStartIdx !== undefined) {
    const start = nodes[preferredStartIdx];
    for (let j = 0; j < nodes.length; j++) {
      if (j === preferredStartIdx) continue;
      const dx = nodes[j].x - start.x;
      const dy = nodes[j].y - start.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 28 && dist <= EDGE_DISTANCE) {
        const key = `${preferredStartIdx}-${j}`;
        if (avoidPair?.has(key)) continue;
        candidates.push({
          from: preferredStartIdx,
          to: j,
          weight: nodes[j].isBlock ? 3 : 1,
        });
      }
    }
  }

  if (candidates.length === 0) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.hypot(dx, dy);
        if (dist > 28 && dist <= EDGE_DISTANCE) {
          const forward = Math.random() < 0.5;
          const from = forward ? i : j;
          const to = forward ? j : i;
          const key = `${from}-${to}`;
          if (avoidPair?.has(key)) continue;
          candidates.push({
            from,
            to,
            weight: nodes[to].isBlock ? 3 : 1,
          });
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  let totalWeight = 0;
  for (const c of candidates) totalWeight += c.weight;
  let r = Math.random() * totalWeight;
  for (const c of candidates) {
    r -= c.weight;
    if (r <= 0) return [c.from, c.to];
  }
  const last = candidates[candidates.length - 1];
  return [last.from, last.to];
}

export function BlockchainBackground() {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    let nodes: MeshNode[] = [];
    let pulses: DataPulse[] = [];
    let ripples: BlockRipple[] = [];
    let rafId: number | null = null;
    let lastTimestamp = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const targetPulseCount = () => (width < 640 ? 2 : width < 768 ? 3 : 5);

    const configureCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      nodes = createNodes(width, height);
      pulses = [];
      ripples = [];
    };

    const spawnPulse = (preferredStartIdx?: number): DataPulse | null => {
      const activePairs = new Set(pulses.map((p) => `${p.fromIdx}-${p.toIdx}`));
      const edge = pickActiveEdge(nodes, preferredStartIdx, activePairs);
      if (!edge) return null;

      return {
        fromIdx: edge[0],
        toIdx: edge[1],
        t: 0,
        speed: 0.0065 + Math.random() * 0.0045,
        color: Math.random() < 0.6 ? "red" : "emerald",
      };
    };

    const ensurePulses = () => {
      const desired = targetPulseCount();
      let attempts = 0;
      while (pulses.length < desired && attempts < 8) {
        const next = spawnPulse();
        if (!next) break;
        // Stagger initial positions slightly on first fill
        next.t = Math.random() * 0.35;
        pulses.push(next);
        attempts++;
      }
    };

    const drawFrame = (now: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      const dt =
        animate && lastTimestamp > 0
          ? Math.min((now - lastTimestamp) / 16.667, 2.2)
          : 1;
      lastTimestamp = now;

      // 1. Drift nodes calmly and wrap cleanly outside viewport edges
      if (animate) {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.x += n.vx * dt;
          n.y += n.vy * dt;

          if (n.x < -BOUNDS_MARGIN) n.x = width + BOUNDS_MARGIN;
          else if (n.x > width + BOUNDS_MARGIN) n.x = -BOUNDS_MARGIN;

          if (n.y < -BOUNDS_MARGIN) n.y = height + BOUNDS_MARGIN;
          else if (n.y > height + BOUNDS_MARGIN) n.y = -BOUNDS_MARGIN;
        }
      }

      // Precompute pointer proximity [0..1] per node
      const proximity = new Float32Array(nodes.length);
      if (pointer.active) {
        for (let i = 0; i < nodes.length; i++) {
          const dist = Math.hypot(nodes[i].x - pointer.x, nodes[i].y - pointer.y);
          if (dist < POINTER_RADIUS) {
            const p = 1 - dist / POINTER_RADIUS;
            proximity[i] = p * p; // smooth ease
          }
        }
      }

      // 2. Draw hairline Zinc edges between nearby nodes
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);

          if (dist <= EDGE_DISTANCE) {
            const distanceFade = 1 - dist / EDGE_DISTANCE;
            const hoverBoost = Math.max(proximity[i], proximity[j]) * 0.08;
            const alpha = Math.min(0.16, distanceFade * 0.14 + hoverBoost);

            ctx.strokeStyle = `rgba(161, 161, 170, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // 3. Advance & render live x402 & settlement pulses
      if (animate) {
        ensurePulses();

        for (let i = pulses.length - 1; i >= 0; i--) {
          const pulse = pulses[i];
          const from = nodes[pulse.fromIdx];
          const to = nodes[pulse.toIdx];

          if (!from || !to) {
            pulses.splice(i, 1);
            continue;
          }

          const edgeDist = Math.hypot(to.x - from.x, to.y - from.y);
          if (edgeDist > EDGE_BREAK_DISTANCE || edgeDist < 1) {
            // Node wrapped across viewport edge; retire gracefully
            pulses.splice(i, 1);
            continue;
          }

          pulse.t += pulse.speed * dt;

          if (pulse.t >= 1) {
            if (to.isBlock) {
              ripples.push({
                x: to.x,
                y: to.y,
                startTime: now,
                duration: RIPPLE_DURATION_MS,
                color: pulse.color,
                baseSize: to.size,
              });
            }

            const chained = spawnPulse(pulse.toIdx);
            if (chained) {
              pulses[i] = chained;
            } else {
              pulses.splice(i, 1);
            }
            continue;
          }

          const rgb = COLORS[pulse.color];
          const px = from.x + (to.x - from.x) * pulse.t;
          const py = from.y + (to.y - from.y) * pulse.t;

          // Short tapered trail along the active edge
          const trailT = Math.max(0, pulse.t - 0.18);
          const tx = from.x + (to.x - from.x) * trailT;
          const ty = from.y + (to.y - from.y) * trailT;

          const grad = ctx.createLinearGradient(tx, ty, px, py);
          grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
          grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.72)`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          // Subtle soft halo + crisp 2px packet dot
          ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22)`;
          ctx.beginPath();
          ctx.arc(px, py, 4.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.95)`;
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Render expanding 500ms settlement rings on Block Nodes
      if (animate && ripples.length > 0) {
        for (let i = ripples.length - 1; i >= 0; i--) {
          const ripple = ripples[i];
          const progress = (now - ripple.startTime) / ripple.duration;
          if (progress >= 1) {
            ripples.splice(i, 1);
            continue;
          }

          const eased = 1 - Math.pow(1 - progress, 3);
          const ringSize = ripple.baseSize + eased * 18;
          const alpha = (1 - eased) * 0.55;
          const rgb = COLORS[ripple.color];

          ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          drawRoundedSquare(ctx, ripple.x, ripple.y, ringSize, 3 + eased * 3);
          ctx.stroke();
        }
      }

      // 5. Render GPU Compute Nodes (circles) & Blockchain Block Nodes (rounded squares)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const prox = proximity[i];

        if (n.isBlock) {
          // Dark core mask so edges stop cleanly at the block border
          drawRoundedSquare(ctx, n.x, n.y, n.size, 2);
          ctx.fillStyle = "rgba(9, 9, 11, 0.92)";
          ctx.fill();

          const borderAlpha = 0.75 + prox * 0.25;
          ctx.strokeStyle =
            prox > 0.05
              ? `rgba(161, 161, 170, ${(0.45 + prox * 0.45).toFixed(3)})`
              : `rgba(63, 63, 70, ${borderAlpha.toFixed(3)})`; // #3F3F46
          ctx.lineWidth = 1;
          ctx.stroke();

          // Tiny crisp inner dot
          ctx.fillStyle =
            prox > 0.05
              ? `rgba(250, 250, 250, ${(0.55 + prox * 0.4).toFixed(3)})`
              : "rgba(161, 161, 170, 0.55)";
          ctx.beginPath();
          ctx.arc(n.x, n.y, 1.15, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const fillAlpha = 0.42 + prox * 0.46;
          ctx.fillStyle =
            prox > 0.05
              ? `rgba(212, 212, 216, ${fillAlpha.toFixed(3)})`
              : `rgba(113, 113, 122, ${fillAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.size + prox * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const startLoop = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      lastTimestamp = 0;

      if (reducedMotion) {
        drawFrame(performance.now(), false);
        return;
      }

      const tick = (now: number) => {
        drawFrame(now, true);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    configureCanvas();
    startLoop();

    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        configureCanvas();
        if (reducedMotion) {
          drawFrame(performance.now(), false);
        }
      }, 150);
    };

    const handleMouseMove = (event: MouseEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      if (reducedMotion) {
        drawFrame(performance.now(), false);
      }
    };

    const handlePointerReset = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
      if (reducedMotion) {
        drawFrame(performance.now(), false);
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      startLoop();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTimestamp = 0;
      }
    };

    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerReset);
    window.addEventListener("blur", handlePointerReset);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handlePointerReset);
      window.removeEventListener("blur", handlePointerReset);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 select-none overflow-hidden"
    >
      {/* Layer 1A: Subtle 48px Architectural Grid masked cleanly into #09090B */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(39, 39, 42, 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(39, 39, 42, 0.35) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 80% 70% at 50% 34%, black 18%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 70% at 50% 34%, black 18%, transparent 100%)",
        }}
      />

      {/* Layer 1B: Ultra-subtle Top-Center Avalanche Red Ambient Tint */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 46% at 50% 0%, rgba(232, 65, 66, 0.07) 0%, rgba(232, 65, 66, 0.025) 28%, transparent 55%)",
        }}
      />

      {/* Layer 2: Retina HTML5 Canvas GPU & Blockchain Node Mesh */}
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />

      {/* Layer 3: Subtle Readability Vignette keeping hero zone calm for projector contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 50% 34% at 50% 24%, rgba(9, 9, 11, 0.44) 0%, rgba(9, 9, 11, 0.14) 55%, transparent 100%), radial-gradient(ellipse 92% 88% at 50% 50%, transparent 58%, rgba(9, 9, 11, 0.62) 100%)",
        }}
      />
    </div>
  );
}
