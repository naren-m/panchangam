import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mesh, OrthographicCamera, WebGLRenderer, type Scene } from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import { ExplainableName } from '../DayDetail/NameExplanationDialog';
import { NAKSHATRA_EXPLANATIONS } from '../../data/nameExplanations';
import { SIGNS, nakshatraName, type GrahaId } from '../../utils/jyotishaChart';
import { drawSky } from './drawSky';
import { FONT_SIZE, SIZE, skyLayout, type Box } from './skyLayout';
import { elongationOf, moonPhase } from './skyScene';

interface SkyProps {
  snapshot: SkySnapshot;
  latitude: number;
  longitude: number;
  selected: GrahaId | null;
  onSelect: (id: GrahaId) => void;
}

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

  useLayoutEffect(() => {
    let created: WebGLRenderer;
    try {
      created = new WebGLRenderer({ antialias: true });
    } catch {
      setUnavailable(true);
      return;
    }
    created.setPixelRatio(window.devicePixelRatio);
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
    const scene = drawSky({ snapshot, observer: { latitude, longitude }, selected, grid });
    renderer.current.render(scene, new OrthographicCamera(0, SIZE, 0, SIZE, -1, 1));
    dispose(scene);
  }, [snapshot, latitude, longitude, selected, grid]);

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

  return (
    <section aria-label="Sky" className="min-w-0 space-y-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-900" style={{ containerType: 'inline-size' }}>
        <div ref={mount} className="absolute inset-0" />
        <div aria-hidden="true" className="absolute inset-0 text-[10px] text-white [text-shadow:0_0_2px_#000]">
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
          {/* The Moon comes last, so that it takes the tap when bodies are close. */}
          {[...bodies].sort((a, b) => Number(a.id === 'moon') - Number(b.id === 'moon')).map(body => (
            <button
              key={body.id}
              type="button"
              tabIndex={-1}
              data-body={body.id}
              onClick={() => onSelect(body.id)}
              className="absolute aspect-square -translate-x-1/2 -translate-y-1/2"
              style={{ ...percent(body), width: `${(body.radius + 6) * 2 / SIZE * 100}%` }}
            />
          ))}
        </div>
        {moonStar && explanation && (
          <>
            {/* A tap on the star itself. Keyboard and screen reader users have the named button below. */}
            <div aria-hidden="true">
              <ExplainableName
                label=""
                content={explanation}
                tabIndex={-1}
                data-star="moon"
                className="absolute aspect-square -translate-x-1/2 -translate-y-1/2"
                style={{ ...percent(moonStar), width: `${24 / SIZE * 100}%` }}
              />
            </div>
            {starLabel && (
              <ExplainableName
                label={moonStar.name}
                content={explanation}
                data-label="moon-star"
                className={`${LABEL} rounded bg-slate-900/80 font-bold text-orange-300`}
                style={labelStyle(starLabel)}
              />
            )}
          </>
        )}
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
              onClick={() => onSelect(body.id)}
              className={`w-full rounded px-2 py-1 text-left ${selected === body.id ? 'bg-orange-500 text-white' : 'bg-orange-50'}`}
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
        <summary className="cursor-pointer">Sky settings</summary>
        {([
          ['Coordinate grid', grid, setGrid],
          ['Planet names on the picture', bodyNames, setBodyNames],
          ['Nakshatra numbers on the picture', numbers, setNumbers],
        ] as const).map(([label, checked, set]) => (
          <label key={label} className="flex items-center gap-2 py-1">
            <input type="checkbox" checked={checked} onChange={() => set(!checked)} />
            {label}
          </label>
        ))}
      </details>
    </section>
  );
};
