import { vi } from 'vitest';

/** Makes the browser refuse one time zone, as an older browser does with a zone that is new. */
export function withoutZone(missing: string): void {
  const real = Intl.DateTimeFormat;
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(((locale?: string, options?: Intl.DateTimeFormatOptions) => {
    if (options?.timeZone === missing) throw new RangeError(`Invalid time zone specified: ${missing}`);
    return new real(locale, options);
  }) as typeof Intl.DateTimeFormat);
}
