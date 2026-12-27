import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { FULL_VIEW, isDrag, panBy, pinch, zoomAt, type Point, type View } from './skyGestures';

/** The wheel has no "gesture end" event: this much quiet counts as one. */
const WHEEL_END_MS = 200;

interface Finger { start: Point; now: Point }

/**
 * Pinch, drag and wheel on the frame around the picture. `settledScale` changes only when a gesture ends,
 * so that the canvas is drawn again once and not on every move.
 */
export function useSkyGestures() {
  const frame = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(FULL_VIEW);
  const [settledScale, setSettledScale] = useState(FULL_VIEW.scale);
  const latest = useRef<View>(FULL_VIEW);
  const fingers = useRef(new Map<number, Finger>());
  const dragged = useRef(false);
  const wheelEnd = useRef<ReturnType<typeof setTimeout>>();

  const show = (next: View) => {
    latest.current = next;
    setView(next);
  };

  /** A client position as a fraction of the frame. */
  const inFrame = ({ x, y }: Point): Point => {
    const box = frame.current!.getBoundingClientRect();
    const width = box.width || 1;
    return { x: (x - box.left) / width, y: (y - box.top) / width };
  };

  // Events from a dialog opened by a button in the frame reach React's handlers too: they are not gestures.
  const outside = (event: { currentTarget: Element; target: EventTarget }) =>
    !event.currentTarget.contains(event.target as Node);

  const onPointerDown = (event: PointerEvent) => {
    if (outside(event) || event.button > 0) return;
    if (!fingers.current.size) dragged.current = false;
    const at = { x: event.clientX, y: event.clientY };
    fingers.current.set(event.pointerId, { start: at, now: at });
    if (fingers.current.size > 1) {
      dragged.current = true;
      for (const id of fingers.current.keys()) frame.current!.setPointerCapture?.(id);
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const finger = fingers.current.get(event.pointerId);
    if (!finger) return;
    const before = [...fingers.current.values()].slice(0, 2).map(f => inFrame(f.now));
    const last = finger.now;
    finger.now = { x: event.clientX, y: event.clientY };
    if (fingers.current.size > 1) {
      const after = [...fingers.current.values()].slice(0, 2).map(f => inFrame(f.now));
      show(pinch(latest.current, [before[0], before[1]], [after[0], after[1]]));
      return;
    }
    let from = last;
    if (!dragged.current) {
      if (!isDrag(finger.start, finger.now)) return;
      dragged.current = true;
      from = finger.start;
      // Only now: capturing at the press would take the click away from the button under it.
      frame.current!.setPointerCapture?.(event.pointerId);
    }
    const [a, b] = [inFrame(from), inFrame(finger.now)];
    show(panBy(latest.current, b.x - a.x, b.y - a.y));
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (fingers.current.delete(event.pointerId) && !fingers.current.size) setSettledScale(latest.current.scale);
  };

  // The click that ends a drag must not select anything. A keyboard click has detail 0 and always counts.
  const onClickCapture = (event: MouseEvent) => {
    if (outside(event) || !dragged.current || !event.detail) return;
    event.preventDefault();
    event.stopPropagation();
  };

  // Added by hand: React's wheel listener is passive and cannot stop the page from scrolling.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      // A trackpad pinch arrives as a wheel with Ctrl and small steps.
      const next = zoomAt(latest.current, Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), inFrame({ x: event.clientX, y: event.clientY }));
      // At either end of the range the wheel scrolls the page as usual.
      if (next.scale === latest.current.scale) return;
      event.preventDefault();
      show(next);
      clearTimeout(wheelEnd.current);
      wheelEnd.current = setTimeout(() => setSettledScale(latest.current.scale), WHEEL_END_MS);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      clearTimeout(wheelEnd.current);
    };
  }, []);

  const reset = () => {
    clearTimeout(wheelEnd.current);
    show(FULL_VIEW);
    setSettledScale(FULL_VIEW.scale);
  };

  return {
    frame,
    view,
    settledScale,
    reset,
    handlers: {
      onPointerDown, onPointerMove, onClickCapture,
      onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onPointerLeave: onPointerEnd,
    },
  };
}
