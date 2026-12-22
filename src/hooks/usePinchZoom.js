import { useEffect, useLayoutEffect, useRef, useState } from "react";

const PHONE = "(max-width: 640px)";
const MAX_ZOOM = 2.5;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const gap = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

// Two-finger zoom of the content of a scroll box, on phones only. While the
// fingers move the content is only stretched with a transform; when they lift,
// the zoom is committed (the caller redraws at baseSize * zoom) and the box is
// scrolled so the point between the fingers stays where it was. The zoom goes
// from "fits the box's width" to MAX_ZOOM times baseSize.
export function usePinchZoom(boxRef, contentRef, baseSize) {
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const anchor = useRef(null);
  useEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!box || !content) return;
    let pinch = null;
    const reset = () => {
      content.style.transform = "";
      content.style.transformOrigin = "";
    };
    const onStart = (e) => {
      if (e.touches.length !== 2 || !window.matchMedia(PHONE).matches) return;
      const [a, b] = e.touches;
      const rect = box.getBoundingClientRect();
      const fx = (a.clientX + b.clientX) / 2 - rect.left - box.clientLeft;
      const fy = (a.clientY + b.clientY) / 2 - rect.top - box.clientTop;
      pinch = {
        gap: gap(a, b),
        zoom: zoomRef.current,
        min: Math.min(1, box.clientWidth / baseSize),
        fx,
        fy,
        // The point between the fingers, in the content's own pixels.
        x: box.scrollLeft + fx,
        y: box.scrollTop + fy,
        scale: 1,
      };
      content.style.transformOrigin = `${pinch.x}px ${pinch.y}px`;
    };
    const onMove = (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [a, b] = e.touches;
      const next = clamp(
        (pinch.zoom * gap(a, b)) / pinch.gap,
        pinch.min,
        MAX_ZOOM,
      );
      pinch.scale = next / pinch.zoom;
      content.style.transform = `scale(${pinch.scale})`;
    };
    const onEnd = (e) => {
      if (!pinch || e.touches.length >= 2) return;
      const { scale, zoom: from, x, y, fx, fy } = pinch;
      pinch = null;
      if (Math.abs(scale - 1) < 0.01) {
        reset();
        return;
      }
      anchor.current = { left: x * scale - fx, top: y * scale - fy };
      zoomRef.current = from * scale;
      setZoom(from * scale);
    };
    // Safari zooms the page on its own gesture events unless they are stopped.
    const stop = (e) => e.preventDefault();
    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchmove", onMove, { passive: false });
    box.addEventListener("touchend", onEnd);
    box.addEventListener("touchcancel", onEnd);
    box.addEventListener("gesturestart", stop);
    return () => {
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
      box.removeEventListener("gesturestart", stop);
      reset();
    };
  }, [boxRef, contentRef, baseSize]);
  // The content has its new size here: drop the stretch and scroll to the anchor
  // before the frame is painted.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the zoom is committed
  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    const to = anchor.current;
    if (!to || !box || !content) return;
    anchor.current = null;
    content.style.transform = "";
    content.style.transformOrigin = "";
    box.scrollLeft = to.left;
    box.scrollTop = to.top;
  }, [zoom]);
  return zoom;
}
