"use client";

import "./signature-pad.css";
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from "react";

export type SignaturePadHandle = {
  /** Cropped PNG data URL of the ink (transparent background), or null when empty. */
  toPng: () => string | null;
  clear: () => void;
};

type Point = { x: number; y: number };

const INK = "#14181f";
const WIDTH = 2.6;
const MAX_BYTES = 290 * 1024;

/**
 * Canvas signature pad: pointer events (mouse, pen, touch), high-DPI backing store,
 * undo per stroke, clear. Strokes are kept as points so a resize or undo redraws
 * crisply instead of scaling pixels.
 */
export function SignaturePad({
  ref,
  onChange,
  label,
  height = 190,
}: {
  ref?: Ref<SignaturePadHandle>;
  onChange?: (hasInk: boolean) => void;
  label: string;
  height?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const active = useRef<Point[] | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const draw = useCallback(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const dpr = el.width / Math.max(1, el.clientWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, strokes.current);
  }, []);

  const resize = useCallback(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = el.clientWidth;
    el.width = Math.round(w * dpr);
    el.height = Math.round(height * dpr);
    draw();
  }, [draw, height]);

  useEffect(() => {
    resize();
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      // Keep strokes inside the new width (scale x only when the box shrinks/grows).
      const prev = Number(el.dataset.w || el.clientWidth);
      const next = el.clientWidth;
      if (prev && next && prev !== next) {
        const k = next / prev;
        strokes.current = strokes.current.map((s) => s.map((p) => ({ x: p.x * k, y: p.y })));
      }
      el.dataset.w = String(next);
      resize();
    });
    el.dataset.w = String(el.clientWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [resize]);

  const notify = () => onChangeRef.current?.(strokes.current.length > 0);

  const pos = (e: PointerEvent | React.PointerEvent): Point => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = [pos(e)];
    strokes.current = [...strokes.current, active.current];
    draw();
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active.current) return;
    e.preventDefault();
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of events.length ? events : [e.nativeEvent]) active.current.push(pos(ev));
    draw();
  };

  const onUp = () => {
    if (!active.current) return;
    active.current = null;
    notify();
  };

  const clear = useCallback(() => {
    strokes.current = [];
    draw();
    onChangeRef.current?.(false);
  }, [draw]);

  const undo = () => {
    strokes.current = strokes.current.slice(0, -1);
    draw();
    notify();
  };

  useImperativeHandle(ref, () => ({
    clear,
    toPng() {
      const all = strokes.current;
      if (!all.length) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const s of all) {
        for (const p of s) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      }
      const pad = 10;
      const w = Math.max(60, maxX - minX + pad * 2);
      const h = Math.max(30, maxY - minY + pad * 2);
      for (const scale of [3, 2, 1.5, 1]) {
        const out = document.createElement("canvas");
        out.width = Math.min(3000, Math.round(w * scale));
        out.height = Math.min(3000, Math.round(h * scale));
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.setTransform(scale, 0, 0, scale, (pad - minX) * scale, (pad - minY) * scale);
        paint(ctx, all);
        const url = out.toDataURL("image/png");
        if ((url.length - 22) * 0.75 < MAX_BYTES) return url;
      }
      return null;
    },
  }));

  return (
    <div className="sigpad">
      <canvas
        ref={canvas}
        className="sigpad-canvas"
        style={{ height }}
        aria-label={label}
        role="img"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onUp}
      />
      <span className="sigpad-hint" aria-hidden="true">
        {label}
      </span>
      <div className="sigpad-tools">
        <button type="button" onClick={undo}>
          되돌리기
        </button>
        <button type="button" onClick={clear}>
          지우기
        </button>
      </div>
    </div>
  );
}

function paint(ctx: CanvasRenderingContext2D, strokes: Point[][]) {
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0].x, s[0].y, WIDTH / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length - 1; i++) {
      const mx = (s[i].x + s[i + 1].x) / 2;
      const my = (s[i].y + s[i + 1].y) / 2;
      ctx.quadraticCurveTo(s[i].x, s[i].y, mx, my);
    }
    const last = s[s.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
}
