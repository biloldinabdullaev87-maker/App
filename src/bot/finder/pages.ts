export interface FragmentVerdict {
  onFragment: boolean;
  label: string;
  priceTon?: number | null;
}

export function extractFragmentTonPrice(html: string): number | null {
  if (!html) return null;
  // Fragment renders TON values inside .tm-value.icon-ton or .table-cell-value.icon-ton
  const patterns = [
    /(?:Minimum\s+bid|Current\s+bid|Highest\s+bid|Sale\s+price|Price)[^0-9]{0,120}([\d,]+(?:\.\d+)?)/i,
    /icon-ton[^>]*>\s*([\d,]+(?:\.\d+)?)/i,
    /tm-value[^>]*>\s*([\d,]+(?:\.\d+)?)\s*</i,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m?.[1]) {
      const parsed = Number(m[1].replaceAll(',', ''));
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.round(parsed * 100) / 100;
      }
    }
  }
  return null;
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
  const priceTon = extractFragmentTonPrice(html);
  return priceTon !== null
    ? {
        onFragment: true,
        label: match?.[1]?.trim() || 'Unknown',
        priceTon,
      }
    : {
        onFragment: true,
        label: match?.[1]?.trim() || 'Unknown',
      };
}

/** Public t.me page shows profile title/photo/extra only when someone holds the username. */
export function tmeLooksFree(html: string): boolean {
  return (
    !html.includes('tgme_page_title') &&
    !html.includes('tgme_page_photo') &&
    !html.includes('tgme_page_extra')
  );
}
