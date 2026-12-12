export interface FragmentVerdict {
  onFragment: boolean;
  label: string;
}

/**
 * Reads GET https://fragment.com/username/<name> fetched with redirect: 'manual'.
 * 3xx redirect -> not listed on Fragment. 200 -> listed (auction / for sale / sold / taken).
 */
export function parseFragment(
  httpStatus: number,
  html: string,
): FragmentVerdict {
  if (httpStatus >= 300 && httpStatus < 400) {
    return { onFragment: false, label: 'Unavailable' };
  }
  if (httpStatus !== 200) {
    return { onFragment: true, label: 'Unknown' };
  }
  const match = /tm-section-header-status[^>]*>([^<]*)</.exec(html);
  return { onFragment: true, label: match?.[1]?.trim() || 'Unknown' };
}

/** Public t.me page shows profile title/photo/extra only when someone holds the username. */
export function tmeLooksFree(html: string): boolean {
  return (
    !html.includes('tgme_page_title') &&
    !html.includes('tgme_page_photo') &&
    !html.includes('tgme_page_extra')
  );
}
