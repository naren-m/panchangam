import type { SavedSpan } from '../../../services/savedSky';

interface SavedNoticeProps {
  saved: SavedSpan | undefined;
  place: { name: string; timezone: string };
  className?: string;
}

/** Says that the data on show was saved earlier, for when and where it was computed. Nothing for live data. */
export function SavedNotice({ saved, place, className }: SavedNoticeProps) {
  if (!saved) return null;
  const at = (ms: number) => new Intl.DateTimeFormat('en-US', {
    timeZone: place.timezone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZoneName: 'short',
  }).format(ms);
  return (
    <p role="status" className={className}>
      <strong>Offline: saved data.</strong> Computed for {at(saved.from)} to {at(saved.to)}, at {place.name}
      {' '}({saved.latitude.toFixed(2)}, {saved.longitude.toFixed(2)}). Saved {at(saved.savedAt)}.
    </p>
  );
}
