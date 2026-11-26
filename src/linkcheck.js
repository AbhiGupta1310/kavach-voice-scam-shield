// Google Safe Browsing v4 lookup (bonus). A hit forces a "scam" verdict; a miss proves nothing,
// because fresh scam links are rarely listed yet.
const ENDPOINT = 'https://safebrowsing.googleapis.com/v4/threatMatches:find';
const TIMEOUT_MS = 2000;

/** Returns the subset of urls Google flags. Returns [] when no key is set or the lookup fails. */
export async function findDangerousLinks(urls) {
  const key = process.env.SAFE_BROWSING_KEY;
  if (!key || urls.length === 0) return [];
  const withScheme = urls.map((u) => (/^https?:\/\//i.test(u) ? u : `http://${u}`));
  try {
    const res = await fetch(`${ENDPOINT}?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        client: { clientId: 'kavach', clientVersion: '1.0' },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: withScheme.map((url) => ({ url })),
        },
      }),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const { matches = [] } = await res.json();
    console.info(`linkcheck ok checked=${urls.length} flagged=${matches.length}`);
    return matches.map((m) => m.threat.url);
  } catch (err) {
    console.error(`linkcheck fail err=${err.message}`);
    return [];
  }
}
