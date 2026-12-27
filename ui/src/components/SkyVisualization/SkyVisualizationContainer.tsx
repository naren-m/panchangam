import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mesh, OrthographicCamera, WebGLRenderer, type Scene } from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import { ExplainableName } from '../DayDetail/NameExplanationDialog';
import { NAKSHATRA_EXPLANATIONS } from '../../data/nameExplanations';
import { SIGNS, nakshatraName, type GrahaId } from '../../utils/jyotishaChart';
import { drawSky } from './drawSky';
import { tapFeedback } from './haptics';
import { FONT_SIZE, SIZE, skyLayout, type Box } from './skyLayout';
import { elongationOf, moonPhase } from './skyScene';
import { useSkyGestures } from './useSkyGestures';

interface SkyProps {
  snapshot: SkySnapshot;
  latitude: number;
  longitude: number;
  selected: GrahaId | null;
  onSelect: (id: GrahaId) => void;
}

/** Widest the canvas is drawn when zoomed: phones run out of canvas memory far above this. */
const MAX_CANVAS = 2048;
/** The smallest tap target on screen, in CSS pixels. */
const TAP_SIZE = 44;

const NAKSHATRAS = Array.from({ length: 27 }, (_, i) => i + 1);

const percent = ({ x, y }: { x: number; y: number }) => ({ left: `${x / SIZE * 100}%`, top: `${y / SIZE * 100}%` });

/** A label's box on the picture. The text grows and shrinks with the picture, so it stays inside the box. */
const labelStyle = (box: Box) => ({
  ...percent(box),
  width: `${box.width / SIZE * 100}%`,
  height: `${box.height / SIZE * 100}%`,
  fontSize: `${FONT_SIZE / SIZE * 100}cqw`,
});

const LABEL = 'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center whitespace-nowrap leading-none';

// Geometry is new on each draw; materials are shared and stay.
function dispose(scene: Scene) {
  scene.traverse(object => {
    if (object instanceof Mesh) object.geometry.dispose();
  });
}

export const SkyVisualizationContainer: React.FC<SkyProps> = ({ snapshot, latitude, longitude, selected, onSelect }) => {
  const mount = useRef<HTMLDivElement>(null);
  const renderer = useRef<WebGLRenderer | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [grid, setGrid] = useState(false);
  const [bodyNames, setBodyNames] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const { frame, view, settledScale, reset, handlers } = useSkyGestures();
  const zoomed = view.scale > 1;

  useLayoutEffect(() => {
    let created: WebGLRenderer;
    try {
      created = new WebGLRenderer({ antialias: true });
    } catch {
      setUnavailable(true);
      return;
    }
    created.setSize(SIZE, SIZE, false);
    created.domElement.className = 'h-full w-full';
    mount.current?.appendChild(created.domElement);
    renderer.current = created;
    return () => {
      renderer.current = null;
      created.domElement.remove();
      created.dispose();
      created.forceContextLoss();
    };
  }, []);

  // Drawn only when something changes: there is no animation loop.
  useEffect(() => {
    if (!renderer.current) return;
    // Zoomed in, the canvas needs more pixels to stay sharp.
    const ratio = window.devicePixelRatio;
    renderer.current.setPixelRatio(Math.max(ratio, Math.min(ratio * settledScale, MAX_CANVAS / SIZE)));
    const scene = drawSky({ snapshot, observer: { latitude, longitude }, selected, grid });
    renderer.current.render(scene, new OrthographicCamera(0, SIZE, 0, SIZE, -1, 1));
    dispose(scene);
  }, [snapshot, latitude, longitude, selected, grid, settledScale]);

  if (unavailable) {
    return (
      <section aria-label="Sky" className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-gray-800">
        The sky picture needs WebGL, which this browser or device does not offer. The box chart still works.
      </section>
    );
  }

  const { bodies, labels, moonStar } = skyLayout(snapshot, { latitude, longitude }, { bodyNames, numbers });
  const below = bodies.filter(body => !body.is_visible);
  const elongation = elongationOf(snapshot);
  const phase = elongation === undefined ? undefined : moonPhase(elongation);
  const moon = bodies.find(body => body.id === 'moon');
  const moonNakshatra = moon?.nakshatra;
  const starLabel = labels.find(label => label.key === 'moon-star');
  const explanation = moon && {
    entry: NAKSHATRA_EXPLANATIONS[moon.nakshatra - 1],
    why: `The Moon is about ${Math.floor(moon.longitude)}° along the 360° circle of the sky, so it is in `
      + `${nakshatraName(moon.nakshatra)}, nakshatra number ${moon.nakshatra} of 27.`,
  };

  const select = (id: GrahaId) => {
    tapFeedback();
    onSelect(id);
  };
  // The picture's transform scales the targets too, so their least size is divided by the zoom.
  const tapSize = `${TAP_SIZE / view.scale}px`;

  return (
    <section aria-label="Sky" className="min-w-0 space-y-2">
      {/* overflow: clip, so that focusing a button outside the zoomed view cannot scroll the frame. */}
      <div
        ref={frame}
        data-frame="sky"
        {...handlers}
        className={`relative aspect-square w-full select-none overflow-hidden rounded-lg bg-slate-900 ${zoomed ? 'touch-none cursor-grab' : 'touch-pan-x touch-pan-y'}`}
        style={{ containerType: 'inline-size', overflow: 'clip' }}
      >
        <div
          data-picture="sky"
          className="absolute inset-0 origin-top-left"
          style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.scale})` }}
        >
          <div ref={mount} className="absolute inset-0" />
          {/* Before the other targets, so that its enlarged tap area lies under the bodies and the star. */}
          {moonStar && explanation && starLabel && (
            <ExplainableName
              label={moonStar.name}
              content={explanation}
              data-label="moon-star"
              className={`${LABEL} rounded bg-slate-900/80 font-bold text-orange-300 before:absolute before:h-full before:min-h-[var(--tap)] before:w-full before:min-w-[var(--tap)]`}
              style={{ ...labelStyle(starLabel), '--tap': tapSize } as React.CSSProperties}
            />
          )}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[10px] text-white [text-shadow:0_0_2px_#000]">
            {labels.filter(label => label.key !== 'moon-star').map(label => {
              const current = label.key === `nakshatra-${moonNakshatra}`;
              return (
                <span
                  key={label.key}
                  data-label={label.key}
                  className={`${LABEL} ${current ? 'rounded bg-orange-700 font-bold' : 'font-semibold'}`}
                  style={labelStyle(label)}
                >
                  {label.text}
                </span>
              );
            })}
            {/* A tap on the Moon's star itself. Keyboard and screen reader users have the named button above. */}
            {moonStar && explanation && (
              <ExplainableName
                label=""
                content={explanation}
                tabIndex={-1}
                data-star="moon"
                className="pointer-events-auto absolute aspect-square -translate-x-1/2 -translate-y-1/2"
                style={{ ...percent(moonStar), width: `${24 / SIZE * 100}%`, minWidth: tapSize }}
              />
            )}
            {/* The Moon comes last, so that it takes the tap when bodies or its star are close. */}
            {[...bodies].sort((a, b) => Number(a.id === 'moon') - Number(b.id === 'moon')).map(body => (
              <button
                key={body.id}
                type="button"
                tabIndex={-1}
                data-body={body.id}
                onClick={() => select(body.id)}
                className="pointer-events-auto absolute aspect-square -translate-x-1/2 -translate-y-1/2"
                style={{ ...percent(body), width: `${(body.radius + 6) * 2 / SIZE * 100}%`, minWidth: tapSize }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-gray-600">
        <span>Pinch or scroll on the picture to zoom, then drag to move.</span>
        <button
          type="button"
          onClick={reset}
          disabled={!zoomed}
          className="min-h-11 shrink-0 rounded-lg border border-orange-300 bg-white px-3 text-sm text-gray-800 disabled:opacity-50"
        >
          Reset view
        </button>
      </div>
      <p className="text-center text-xs text-gray-600">
        One main star for each nakshatra. Traditions differ on which star it is.
      </p>

      {phase && <p className="text-center text-sm">Moon: {phase.name}, {Math.round(phase.illumination * 100)}% lit.</p>}
      <p className="text-center text-xs text-gray-600">
        {below.length
          ? `Below the horizon now (shown dim): ${below.map(body => body.name).join(', ')}.`
          : 'All seven are above the horizon now.'}
      </p>

      <ul aria-label="Bodies in the sky" className="space-y-1 text-sm">
        {bodies.map(body => (
          <li key={body.id}>
            <button
              type="button"
              aria-pressed={selected === body.id}
              onClick={() => select(body.id)}
              className={`min-h-11 w-full rounded px-2 py-1 text-left ${selected === body.id ? 'bg-orange-500 text-white' : 'bg-orange-50'}`}
            >
              {body.name}: {SIGNS[body.sign - 1]} · {nakshatraName(body.nakshatra)}
              {!body.is_visible && ' · below the horizon'}
            </button>
          </li>
        ))}
      </ul>

      <ol aria-label="Nakshatra names" className="grid grid-cols-3 gap-x-2 text-[11px] text-gray-600">
        {NAKSHATRAS.map(n => (
          <li key={n} aria-current={n === moonNakshatra || undefined} className={n === moonNakshatra ? 'font-bold text-orange-700' : ''}>
            {n}. {nakshatraName(n)}
          </li>
        ))}
      </ol>

      <details className="text-sm">
        <summary className="cursor-pointer py-3">Sky settings</summary>
        {([
          ['Coordinate grid', grid, setGrid],
          ['Planet names on the picture', bodyNames, setBodyNames],
          ['Nakshatra numbers on the picture', numbers, setNumbers],
        ] as const).map(([label, checked, set]) => (
          <label key={label} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={checked} onChange={() => set(!checked)} />
            {label}
          </label>
        ))}
      </details>
    </section>
  );
};
