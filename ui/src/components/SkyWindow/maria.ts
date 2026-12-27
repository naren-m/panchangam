// The Moon's soft seas and small craters, ported from docs/prototypes/204-sky-window/index.html.
// Used on the map of the Moon's sphere and on the flat face in the panel.
import { clamp } from './skyMath';

const MARIA = [[-.3, .42, .27], [.2, .4, .17], [.36, .14, .19], [.68, .3, .1], [-.62, .1, .24], [-.55, -.12, .2], [-.22, -.32, .17], [-.52, -.42, .11], [.58, -.08, .14], [.42, -.24, .1], [0, .12, .1]];
const CR = [[-.12, -.7, .05], [-.33, .16, .045], [-.55, .13, .03], [.3, -.62, .04], [.1, -.45, .035], [-.2, -.58, .03], [.05, .75, .035], [.55, .6, .03], [.7, -.45, .035], [-.7, .4, .03]];

/** `sphere` draws on the 1024 × 512 map of the sphere; without it, on a disc around 0, 0. */
export function maria(c: CanvasRenderingContext2D, rx: number, ry: number, sphere: boolean) {
  const at = (x: number, y: number) => {
    if (!sphere) return [x * rx, -y * ry, 1];
    const la = Math.asin(y), lo = Math.asin(clamp(x / Math.cos(la), -1, 1));
    return [256 + lo / Math.PI * 512, 256 - la / Math.PI * 512, 1 / Math.cos(la) / Math.max(.6, Math.cos(lo))];
  };
  const blob = (x: number, y: number, q: number, col: string, a: number, m: number) => {
    const [X, Y, sx] = at(x, y);
    c.save();
    c.translate(X, Y);
    c.scale(sx * rx * q, ry * q);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${col},${a})`);
    g.addColorStop(m, `rgba(${col},${a * .85})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 1, 0, 7);
    c.fill();
    c.restore();
  };
  for (const [x, y, q] of MARIA) blob(x, y, q * 1.25, '112,113,117', .62, .5);
  for (const [x, y, q] of CR) {
    blob(x, y, q * 2.6, '255,255,252', .45, .1);
    blob(x, y, q * .8, '150,148,144', .5, .6);
  }
}
