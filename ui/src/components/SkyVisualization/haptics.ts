const TAP_MS = 10;

/** A short buzz. It does nothing where the browser cannot vibrate (iOS, desktop Safari). */
export function tapFeedback() {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(TAP_MS);
}
