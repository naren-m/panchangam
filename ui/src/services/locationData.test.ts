import { describe, expect, it } from 'vitest';

import { countryOf, popularLocations } from './locationData';

const STATE_CAPITALS = [
  'Amaravati', 'Itanagar', 'Dispur', 'Patna', 'Raipur', 'Panaji', 'Gandhinagar', 'Chandigarh', 'Shimla', 'Ranchi',
  'Bangalore', 'Thiruvananthapuram', 'Bhopal', 'Mumbai', 'Imphal', 'Shillong', 'Aizawl', 'Kohima', 'Bhubaneswar',
  'Jaipur', 'Gangtok', 'Chennai', 'Hyderabad', 'Agartala', 'Lucknow', 'Dehradun', 'Kolkata',
];

describe('bundled places', () => {
  it.each(popularLocations)('$name has a valid time zone and sits in its country', location => {
    expect(() => new Intl.DateTimeFormat('en', { timeZone: location.timezone })).not.toThrow();
    const country = countryOf(location);
    if (country === 'India') {
      expect(location.latitude).toBeGreaterThanOrEqual(6);
      expect(location.latitude).toBeLessThanOrEqual(37.5);
      expect(location.longitude).toBeGreaterThanOrEqual(68);
      expect(location.longitude).toBeLessThanOrEqual(98);
    }
    // A US name ends in a state. This catches a new country that was left to the default.
    if (country === 'United States') expect(location.name).toMatch(/, ([A-Z]{2}|California)$/);
  });

  it('has no name twice', () => {
    const names = popularLocations.map(location => location.name);
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
  });

  it.each(STATE_CAPITALS)('has the state capital %s in India time', city => {
    expect(popularLocations.find(location => location.name.startsWith(`${city}, `)))
      .toMatchObject({ timezone: 'Asia/Kolkata' });
  });
});
