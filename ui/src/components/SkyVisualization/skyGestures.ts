// Zoom and pan of the sky picture. Lengths are fractions of the frame's width, so a view survives a resize.
export interface Point { x: number; y: number }
/** The picture is drawn `scale` times as large, with its top left corner at x,y. */
export interface View extends Point { scale: number }

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
export const FULL_VIEW: View = { scale: 1, x: 0, y: 0 };
/** A pointer that moves further than this, in CSS pixels, is dragging and not tapping. */
export const TAP_SLOP = 8;

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The nearest view that is in the zoom range and leaves no empty strip inside the frame. */
export function clampView({ scale, x, y }: View): View {
  const s = between(scale, MIN_SCALE, MAX_SCALE);
  return { scale: s, x: between(x, 1 - s, 0), y: between(y, 1 - s, 0) };
}

export const panBy = (view: View, dx: number, dy: number) => clampView({ ...view, x: view.x + dx, y: view.y + dy });

/** Zooms by `factor`, keeping what is under `at` (a point of the frame) where it is. */
export function zoomAt(view: View, factor: number, at: Point): View {
  const scale = between(view.scale * factor, MIN_SCALE, MAX_SCALE);
  const grow = scale / view.scale;
  return clampView({ scale, x: at.x - (at.x - view.x) * grow, y: at.y - (at.y - view.y) * grow });
}

/** Two fingers moved from `from` to `to`: zoom by how they spread, then follow their middle. */
export function pinch(view: View, from: [Point, Point], to: [Point, Point]): View {
  const spread = ([a, b]: [Point, Point]) => Math.hypot(b.x - a.x, b.y - a.y);
  const middle = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = middle(from);
  const end = middle(to);
  const zoomed = zoomAt(view, spread(from) ? spread(to) / spread(from) : 1, start);
  return panBy(zoomed, end.x - start.x, end.y - start.y);
}

export const isDrag = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y) > TAP_SLOP;
