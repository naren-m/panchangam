import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { SettingsPanel } from './SettingsPanel';
import type { Settings } from '../../types/panchangam';

vi.mock('./ApiHealthCheck', () => ({ ApiHealthCheck: () => null }));

const settings: Settings = {
  calculation_method: 'Drik',
  locale: 'en',
  region: 'global',
  time_format: '12',
  location: { name: 'Chennai', latitude: 13, longitude: 80, timezone: 'Asia/Kolkata', region: 'IN' },
};

describe('SettingsPanel', () => {
  it('shows Amanta, the order the day view uses, when no calendar system is chosen', () => {
    render(<SettingsPanel settings={settings} onSettingsChange={() => {}} onClose={() => {}} />);
    expect(screen.getByDisplayValue(/^Amanta/)).toBeInTheDocument();
  });
});
