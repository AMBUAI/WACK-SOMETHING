/**
 * The game's permanent, built-in cartoon mole.
 *
 * It is an inline SVG compiled into the app binary, so it can never be
 * missing, blank or broken, and it is never written to storage. The player's
 * custom photo lives in a completely separate storage key, which means
 * "reset to default" can only ever fall back to this artwork.
 */

const MOLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
<defs>
<radialGradient id="wsBg" cx="38%" cy="28%" r="82%">
<stop offset="0" stop-color="#8ff0d4"/>
<stop offset="1" stop-color="#17a084"/>
</radialGradient>
<linearGradient id="wsFur" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#a2703f"/>
<stop offset="1" stop-color="#6a4224"/>
</linearGradient>
<radialGradient id="wsMuzzle" cx="50%" cy="38%" r="72%">
<stop offset="0" stop-color="#f0cda6"/>
<stop offset="1" stop-color="#cfa072"/>
</radialGradient>
</defs>
<circle cx="128" cy="128" r="126" fill="url(#wsBg)"/>
<circle cx="128" cy="128" r="117" fill="#fff6e6"/>
<circle cx="58" cy="84" r="25" fill="#6a4224"/>
<circle cx="198" cy="84" r="25" fill="#6a4224"/>
<circle cx="58" cy="84" r="13" fill="#e8a0ad"/>
<circle cx="198" cy="84" r="13" fill="#e8a0ad"/>
<ellipse cx="128" cy="140" rx="86" ry="80" fill="url(#wsFur)"/>
<ellipse cx="104" cy="94" rx="44" ry="26" fill="#ffffff" opacity="0.12"/>
<ellipse cx="100" cy="122" rx="19" ry="21" fill="#ffffff"/>
<ellipse cx="156" cy="122" rx="19" ry="21" fill="#ffffff"/>
<circle cx="103" cy="125" r="10" fill="#241a12"/>
<circle cx="159" cy="125" r="10" fill="#241a12"/>
<circle cx="99" cy="119" r="3.6" fill="#ffffff"/>
<circle cx="155" cy="119" r="3.6" fill="#ffffff"/>
<path d="M80 96 q20 -13 38 -2" stroke="#4a2f1c" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M138 94 q18 -10 38 2" stroke="#4a2f1c" stroke-width="7" fill="none" stroke-linecap="round"/>
<ellipse cx="74" cy="158" rx="16" ry="11" fill="#ff8fa3" opacity="0.55"/>
<ellipse cx="182" cy="158" rx="16" ry="11" fill="#ff8fa3" opacity="0.55"/>
<ellipse cx="128" cy="168" rx="45" ry="34" fill="url(#wsMuzzle)"/>
<path d="M128 142 c15 0 23 9 23 18 c0 11 -11 19 -23 19 c-12 0 -23 -8 -23 -19 c0 -9 8 -18 23 -18 z" fill="#ff7aa2"/>
<ellipse cx="119" cy="154" rx="6" ry="4" fill="#ffffff" opacity="0.55"/>
<path d="M128 179 v9" stroke="#8a5a3c" stroke-width="5" stroke-linecap="round"/>
<path d="M128 188 q-14 13 -27 3" stroke="#8a5a3c" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M128 188 q14 13 27 3" stroke="#8a5a3c" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M72 178 h-26 M72 190 h-24" stroke="#4a2f1c" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>
<path d="M184 178 h26 M184 190 h24" stroke="#4a2f1c" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>
<path d="M128 60 q-9 -19 5 -26" stroke="#4a2f1c" stroke-width="6" fill="none" stroke-linecap="round"/>
</svg>`;

/** Immutable, always-available default mole as a data URI. */
export const DEFAULT_MOLE_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(MOLE_SVG)}`;

export const DEFAULT_MOLE_LABEL = 'Original mole';

export function isDefaultMole(uri: string | null | undefined): boolean {
  return !uri || uri === DEFAULT_MOLE_URI;
}
