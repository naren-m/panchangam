import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mesh, OrthographicCamera, WebGLRenderer, type Scene } from 'three';
import type { SkySnapshot } from '../../services/skyViewApi';
import { SIGNS, nakshatraName, type GrahaId } from '../../utils/jyotishaChart';
import { SIZE, drawSky, place, radiusOf } from './drawSky';
import { elongationOf, moonPhase, nakshatraPoints, skyObjects } from './skyScene';

interface SkyProps {
  snapshot: SkySnapshot;
  latitude: number;
  longitude: number;
  selected: GrahaId | null;
  onSelect: (id: GrahaId) => void;
}

const NAKSHATRAS = Array.from({ length: 27 }, (_, i) => i + 1);

const percent = ({ x, y }: { x: number; y: number }) => ({ left: `${x / SIZE * 100}%`, top: `${y / SIZE * 100}%` });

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

  const bodies = skyObjects(snapshot);
  const below = bodies.filter(body => !body.is_visible);
  const elongation = elongationOf(snapshot);
  const phase = elongation === undefined ? undefined : moonPhase(elongation);
  const moonNakshatra = bodies.find(body => body.id === 'moon')?.nakshatra;

  return (
    <section aria-label="Sky" className="min-w-0 space-y-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-900">
        <div ref={mount} className="absolute inset-0" />
        <div aria-hidden="true" className="absolute inset-0 text-[10px] leading-3 text-white">
          {(['N', 'E', 'S', 'W'] as const).map((point, i) => (
            <span key={point} className="absolute top-1/2 pl-0.5 text-green-300" style={{ left: `${i * 25}%` }}>{point}</span>
          ))}
          {NAKSHATRAS.map(n => {
            const current = n === moonNakshatra;
            if (!numbers && !current) return null;
            const middle = nakshatraPoints(n, snapshot, { latitude, longitude }, 2)[1];
            return (
              <span
                key={n}
                className={`absolute -translate-x-1/2 whitespace-nowrap ${current ? 'z-10 rounded bg-orange-600 px-1 font-bold' : 'text-slate-300'}`}
                style={percent(place(middle))}
              >
                {current ? `${n} ${nakshatraName(n)}` : n}
              </span>
            );
          })}
          {bodies.map(body => {
            const at = place(body.horizontal_coords);
            const size = `${(radiusOf(body.id) + 6) * 2 / SIZE * 100}%`;
            return (
              <button
                key={body.id}
                type="button"
                tabIndex={-1}
                data-body={body.id}
                onClick={() => onSelect(body.id)}
                className={`absolute aspect-square -translate-x-1/2 -translate-y-1/2 ${body.is_visible ? '' : 'opacity-50'}`}
                style={{ ...percent(at), width: size }}
              >
                {bodyNames && <span className="absolute left-1/2 top-full -translate-x-1/2 font-semibold">{body.short}</span>}
              </button>
            );
          })}
        </div>
      </div>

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
