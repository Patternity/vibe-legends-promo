// Poster lettering in the palette of the original striped blaster.
const glyphs = {
  V: 'M0 0H33L46 66 62 0H94L61 100H26Z',
  I: 'M0 0H34V100H0Z',
  B: 'M0 0H47Q83 0 83 26Q83 41 68 47Q87 51 87 72Q87 100 48 100H0ZM31 21V39H41Q52 39 52 30Q52 21 41 21ZM31 59V79H44Q56 79 56 69Q56 59 44 59Z',
  E: 'M0 0H73V25H31V38H66V60H31V75H75V100H0Z',
  L: 'M0 0H32V73H72V100H0Z',
  G: 'M94 14L77 36Q68 26 52 26C24 26 24 76 52 76Q61 76 65 73V63H48V44H94V89Q75 103 51 103C-17 103 -17 -3 51 -3Q80 -3 94 14Z',
  N: 'M0 0H30L64 49V0H94V100H64L30 51V100H0Z',
  D: 'M0 0H41C111 0 111 100 41 100H0ZM32 26V74H39C68 74 68 26 39 26Z',
  S: 'M79 9L69 32C42 16 15 29 46 36C98 45 93 103 40 103Q13 103 -2 89L10 67C36 86 69 75 37 66C-20 56 -7 -3 42 -3Q65 -3 79 9Z',
}
const line = (name, positions) =>
  [...name]
    .map((letter, i) => `<path transform="translate(${positions[i]})" d="${glyphs[letter]}"/>`)
    .join('')
const print = (
  id,
  color,
) => `<g stroke="#180d28" stroke-width="16"><use href="#${id}" y="12"/><use href="#${id}"/></g>
<use href="#${id}" y="9" fill="#ed3e48" stroke="#180d28" stroke-width="6" paint-order="stroke"/>
<use href="#${id}" fill="${color}" stroke="#180d28" stroke-width="4"/>`
export const logo = `<svg class="logo" viewBox="0 0 630 332" role="img" aria-label="Vibe Legends" fill-rule="evenodd" stroke-linejoin="round">
<defs>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#fff270"/><stop offset=".54" stop-color="#ffd12e"/><stop offset=".55" stop-color="#ffbf21"/><stop offset="1" stop-color="#ff922a"/></linearGradient>
<linearGradient id="vanilla" x2="0" y2="1"><stop stop-color="#fffced"/><stop offset=".58" stop-color="#fff5db"/><stop offset=".59" stop-color="#ffe2af"/></linearGradient>
<g id="vibe">${line('VIBE', [0, 94, 136, 229])}</g><g id="legends">${line('LEGENDS', [0, 78, 160, 262, 345, 447, 544])}</g>
</defs>
<g transform="translate(40 51) rotate(-5) skewX(-9)">
<g transform="translate(64 0) scale(1.48 1.4)">${print('vibe', 'url(#sun)')}</g>
<g transform="translate(0 151) scale(.928 1.13)">${print('legends', 'url(#vanilla)')}</g>
</g></svg>`
export const stage = `<div class="stage" aria-hidden="true">
<svg class="scene" viewBox="0 0 700 620" overflow="visible">
<defs>
 <g id="driver" stroke="#170a21" stroke-width="8"><circle r="84" fill="#562d71"/><circle r="70" fill="#160d24"/><circle r="56" fill="#c44261"/><circle r="43" fill="#3c2053"/>
 <circle r="25" fill="#150e24"/><path d="M-56 -33Q-41 -60 -13 -64M46 47Q56 39 61 24" fill="none" stroke="#ffe060" stroke-width="6" stroke-linecap="round"/></g>
 <g id="speaker" stroke="#170a21" stroke-width="9" stroke-linejoin="round">
 <path d="M-108 4L-60 -19H156V353L109 389H-108Z" fill="#6f3984"/><path d="M109 5L156 -19V353L109 389Z" fill="#311c47"/>
 <rect x="-108" y="4" width="216" height="385" rx="14" fill="#482358"/>
 <path d="M-95 144H95" stroke="#170a21" stroke-width="22"/><path d="M-96 144H-32" stroke="#fa4341"/><path d="M-32 144H32" stroke="#ffd12e"/><path d="M32 144H96" stroke="#39d86b"/>
 <use href="#driver" transform="translate(0 76) scale(.65)"/><use href="#driver" y="258"/>
 <path d="M-75 361H75" stroke-linecap="round"/>
 </g>
 <path id="glint" fill="#fff5db" d="M0 -27Q4 -4 23 0Q4 5 0 27Q-5 5 -23 0Q-5 -4 0 -27"/>
 <path id="bolt" stroke="#190d24" stroke-linejoin="round" stroke-width="7" d="M4 -57L-25 6H-3L-10 55 31 -15H8L35 -57Z"/>
 <path id="note" stroke="#170a21" stroke-linejoin="round" stroke-width="6" d="M-6 8V-36L32 -24V-6L9 -14V21C7 44 -34 39 -31 21Q-28 4 -6 8Z"/>
 <g id="lp" stroke="#170a21" stroke-width="6">
 <circle r="49" fill="#281635"/><circle r="39" stroke="#723781" fill="none" stroke-width="3"/><circle r="30" fill="none" stroke="#9950a6" stroke-width="2"/><circle r="19" fill="#f64557"/><circle r="4" fill="#ffda40" stroke="none"/>
 <path d="M-36 -14L-26 -30L-14 -14Z M36 14L26 30L14 14Z" fill="#fff5db" stroke="none"/></g>
</defs>
<g fill="none" stroke-linecap="round">
<defs><path id="arc" d="M220 465C625 640 771 304 927 264"/></defs><use href="#arc" stroke="#180d28" stroke-width="126"/>
<use href="#arc" stroke="#36ce71" stroke-width="105"/><use href="#arc" stroke="#ffd12e" stroke-width="71"/><use href="#arc" stroke="#ff434a" stroke-width="33"/>
</g>
<ellipse cx="371" cy="552" rx="285" ry="33" fill="#160b25" opacity=".65"/>
<use href="#speaker" transform="translate(485 132) rotate(13) scale(.99)"/>
<use href="#speaker" transform="translate(155 205) rotate(-16) scale(-.84 .84)"/>
<use href="#bolt" transform="translate(239 90) rotate(-38) scale(-1 .95)" fill="#ffd12e"/>
<use href="#bolt" transform="translate(575 82) rotate(22) scale(.77)" fill="#ffdc39"/>
<use href="#bolt" transform="translate(69 404) rotate(-48) scale(-.75 .75)" fill="#ff6143"/>
<use href="#note" transform="translate(122 125) rotate(-27)" fill="#43e79e"/>
<use href="#note" transform="translate(474 39) rotate(18) scale(.8)" fill="#fc5975"/>
<use href="#note" transform="translate(637 452) rotate(21) scale(1.08)" fill="#ffdd3d"/>
<use href="#lp" transform="translate(548 523) rotate(24) scale(1.1 .94)"/>
<use href="#glint" x="30" y="231"/><use href="#glint" x="398" y="555"/><use href="#glint" x="668" y="140"/>
<use href="#glint" transform="translate(167 54) scale(.58)"/><use href="#glint" transform="translate(87 524) scale(.6)"/>
<use href="#glint" transform="translate(635 383) scale(.55)"/>
<g stroke="#ffdc39" stroke-linecap="round" stroke-width="9"><path d="M601 226l47 -31M616 250l62 -8M612 276l42 19"/></g>
<g stroke="#fff5db" stroke-linecap="round" stroke-width="6"><path d="M63 241l31 10M51 275l35 -2M541 477l12 -24M562 484l24 -16"/></g>
</svg>
<img class="hero-rusta" src="ASSETS/rusta.svg" alt="">
<img class="hero-cargo" src="ASSETS/cargo.svg" alt="">
</div>`
export const icon = (name) =>
  `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
    {
      play: '<path d="M6 4L20 12 6 20Z" fill="currentColor"/>',
      arrow: '<path d="M5 19L19 5M6 5H19V18"/>',
      lock: '<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>',
      download: '<path d="M12 3V16M6 10L12 16L18 10M4 17V21H20V17"/>',
      back: '<path d="M20 12H4M11 5L4 12L11 19"/>',
    }[name]
  }</svg>`
