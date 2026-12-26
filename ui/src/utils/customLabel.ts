import type { Event } from '../types/panchangam';

/** The words for a period's quality, stated as a custom and not as a fact. */
export const customLabel = (quality: Event['quality']) =>
  ({ auspicious: 'by custom: a good time', inauspicious: 'by custom: a time to wait', neutral: 'neutral' })[quality];
