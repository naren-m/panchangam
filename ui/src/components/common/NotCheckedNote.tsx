import React from 'react';

/** Shown with text that no person who knows Sanskrit has reviewed. */
export const NotCheckedNote: React.FC = () => (
  <p role="note" className="mt-2 rounded bg-yellow-50 border border-yellow-300 px-2 py-1 text-xs text-yellow-900">
    Not checked yet: nobody who knows Sanskrit has checked this page.
  </p>
);
