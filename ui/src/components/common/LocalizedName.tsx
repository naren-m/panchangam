import React from 'react';
import { getLocalizedName, type NameKind } from '../../data/localizedNames';
import type { Settings } from '../../types/panchangam';

interface LocalizedNameProps {
  kind: NameKind;
  name: string;
  locale: Settings['locale'] | undefined;
  number?: number;
  /** Shown instead of `name` when there is no localized form. */
  fallback?: string;
}

/** A name in the chosen language, marked with `lang` so screen readers pronounce it. Plain text otherwise. */
export const LocalizedName: React.FC<LocalizedNameProps> = ({ kind, name, locale = 'en', number, fallback = name }) => {
  const localized = getLocalizedName(kind, name, locale, number);
  return localized === name ? <>{fallback}</> : <span lang={locale}>{localized}</span>;
};
