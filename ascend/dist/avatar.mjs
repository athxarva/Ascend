// A tiny avatar maker: black ink faces on white, with halftone dots for hair.
// Every face is plain SVG built from a handful of hand-drawn parts.
const INK = '#16181d', PAPER = '#ffffff';

export const BACKGROUNDS = ['#ffffff', '#f1f0ee', '#e9eefb', '#2f5bd3', '#f2c94c', '#f27fb8', '#7fd1ae', '#ff8a5c', '#b7a4f5'];
export const FILLS = ['dots', 'ink', 'white'];

let serial = 0;
const line = (d, w = 2.8) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, fill, w = 2.8) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, fill = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="none"/>`;
const pair = draw => draw(43, -1) + draw(58, 1);
const n = v => +v.toFixed(2);

// A scalloped edge along an ellipse, for curls and clouds of hair.
function scallop(cx, cy, rx, ry, from, to, count, bump = .2) {
  const at = (deg, k = 1) => { const a = deg * Math.PI / 180; return [n(cx + Math.cos(a) * rx * k), n(cy + Math.sin(a) * ry * k)]; };
  const step = (to - from) / count, [x0, y0] = at(from);
  let d = `M${x0},${y0}`;
  for (let i = 0; i < count; i++) { const [qx, qy] = at(from + step * (i + .5), 1 + bump), [x, y] = at(from + step * (i + 1)); d += ` Q${qx},${qy} ${x},${y}`; }
  return d;
}

const EYES = {
  dots: { label: 'Dots', draw: () => pair(x => `<ellipse cx="${x}" cy="50" rx="1.9" ry="2.5" fill="${INK}" stroke="none"/>`) },
  smiling: { label: 'Smiling', draw: () => pair(x => line(`M${x - 3.2},51 q3.2,-3.6 6.4,0`, 2.4)) },
  sleepy: { label: 'Sleepy', draw: () => pair(x => line(`M${x - 3.2},49.5 q3.2,2.8 6.4,0`, 2.4)) },
  lidded: { label: 'Lidded', draw: () => pair(x => line(`M${x - 3.4},49 h6.8`, 2.4) + dot(x, 51.4, 1.7)) },
  wide: { label: 'Wide', draw: () => pair((x, s) => `<circle cx="${x}" cy="50" r="3.3" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/>` + dot(x + s * .7, 50.4, 1.5)) },
  lashes: { label: 'Lashes', draw: () => pair((x, s) => `<ellipse cx="${x}" cy="50.5" rx="1.9" ry="2.4" fill="${INK}" stroke="none"/>` + line(`M${x + s * 1.6},48.2 l${s * 1.8},-1.6`, 1.8)) },
};
const BROWS = {
  none: { label: 'None', draw: () => '' },
  arch: { label: 'Arch', draw: () => line('M39.5,44 q3.5,-2.6 7,-.6', 2.4) + line('M54.5,43.4 q3.5,-2 7,.6', 2.4) },
  thick: { label: 'Thick', draw: () => shape('M39,44.6 l7.6,-1.8 l.2,2 l-7.6,1.4 z', INK, 1.6) + shape('M54.2,42.8 l7.6,1.8 l-.2,1.6 l-7.6,-1.4 z', INK, 1.6) },
  worried: { label: 'Worried', draw: () => line('M39.5,43 l7,2', 2.4) + line('M54.5,45 l7,-2', 2.4) },
  flat: { label: 'Flat', draw: () => line('M40,43.6 h6.4', 2.6) + line('M54.6,43.6 h6.4', 2.6) },
};
const NOSES = {
  hook: { label: 'Hook', draw: () => line('M51.6,47 L48,59.5 L52.6,59.5', 2.4) },
  line: { label: 'Line', draw: () => line('M50.6,48 L49.6,58.5', 2.4) },
  button: { label: 'Button', draw: () => line('M47.4,57.6 q3,3.4 6,0', 2.4) },
  long: { label: 'Long', draw: () => line('M50.4,45 L50.4,58 q-1,2.4 -3.6,1.6', 2.4) },
};
const MOUTHS = {
  smile: { label: 'Smile', draw: () => line('M45.4,66 q4.8,4 9.6,0', 2.4) },
  grin: { label: 'Grin', draw: () => shape('M44.4,64.6 q6,8 12,0 z', INK, 2.2) + `<rect x="48.4" y="64.8" width="3.6" height="2.6" rx=".6" fill="${PAPER}" stroke="none"/>` },
  calm: { label: 'Calm', draw: () => line('M47,67 h6.4', 2.4) },
  oh: { label: 'Oh', draw: () => `<ellipse cx="50.4" cy="67" rx="2.2" ry="2.8" fill="${INK}" stroke="none"/>` },
  smirk: { label: 'Smirk', draw: () => line('M46,67.4 q5.4,1.2 8.6,-2.6', 2.4) },
  lips: { label: 'Lips', draw: () => shape('M45.6,66.6 q2.4,-2.6 4.6,-1 q2.2,-1.6 4.6,1 q-4.6,4.4 -9.2,0 z', INK, 1.6) },
};
const GLASSES = {
  none: { label: 'None', draw: () => '' },
  round: { label: 'Round', draw: () => pair(x => `<circle cx="${x}" cy="50.5" r="6" fill="none" stroke="${INK}" stroke-width="2.2"/>`) + line('M49,50 q1.4,-1.4 3,0', 2.2) + line('M37,49.6 l-4.4,-1.2', 2.2) + line('M64,49.6 l4.4,-1.2', 2.2) },
  square: { label: 'Square', draw: () => pair(x => `<rect x="${x - 6.2}" y="45.6" width="12.4" height="9.4" rx="2" fill="none" stroke="${INK}" stroke-width="2.2"/>`) + line('M49.2,49.4 h2.6', 2.2) + line('M36.8,48.6 l-4.2,-.8', 2.2) + line('M64.2,48.6 l4.2,-.8', 2.2) },
  shades: { label: 'Shades', draw: () => pair(x => shape(`M${x - 6.6},46.4 h13.2 v3 a6,6 0 0 1 -6,6 h-1.2 a6,6 0 0 1 -6,-6 z`, INK, 2)) + line('M49.6,47.4 h1.8', 2.4) + line('M36.4,47.4 l-3.8,-.6', 2.2) + line('M64.6,47.4 l3.8,-.6', 2.2) },
};
// under: drawn before the features. over: drawn after the mouth.
const EXTRAS = {
  none: { label: 'None', under: () => '', over: () => '' },
  freckles: { label: 'Freckles', under: () => [[39, 58], [42, 60], [38.4, 61.4], [61, 58], [58, 60], [61.6, 61.4]].map(([x, y]) => dot(x, y, .9)).join(''), over: () => '' },
  blush: { label: 'Blush', under: f => `<ellipse cx="39.6" cy="59.4" rx="4" ry="2.6" fill="${f}" stroke="none"/><ellipse cx="61.4" cy="59.4" rx="4" ry="2.6" fill="${f}" stroke="none"/>`, over: () => '' },
  beard: { label: 'Beard', under: f => shape('M33.4,56 C34.6,70 41.4,77.6 50.6,77.6 C60,77.6 66.6,70 67.8,56 C65.6,64.6 61,71.4 50.6,71.4 C40.6,71.4 35.6,64.6 33.4,56 Z', f, 2.2), over: () => '' },
  moustache: { label: 'Moustache', under: () => '', over: () => shape('M43.6,64 q3.4,-3.8 7,-1.6 q3.6,-2.2 7,1.6 q-3.6,-1 -7,.6 q-3.4,-1.6 -7,-.6 z', INK, 1.8) },
};
// back: behind the head. front: over the forehead. f is the fill (dots, ink or white).
const HAIRS = {
  none: { label: 'None', back: () => '', front: () => '' },
  crop: { label: 'Crop', back: () => '', front: f => shape('M31.6,47 C29.4,28 39.4,20.4 51,20.4 C63.4,20.4 72,28 69.6,47 L66.4,40.4 L62.4,43.4 L58.6,36.8 L52.6,41.2 L46.6,36.2 L41.2,42.2 L36.2,38.8 Z', f) },
  swoop: { label: 'Swoop', back: () => '', front: f => shape('M31.4,48 C28.6,28 39.4,19.2 52.4,19.2 C65.4,19.2 73,29 69.8,48 C68.8,40.4 66,35.2 61.2,32.2 C54.2,38.6 42.4,40.2 34,37 C32.4,40.2 31.6,44 31.4,48 Z', f) + line('M47,22.6 C53,28.6 57.4,31 61.2,32.2', 2) },
  curly: { label: 'Curly', back: () => '', front: f => shape(scallop(50.6, 37.4, 23.4, 20, 160, 380, 11, .2) + ' C63,31 39,31 28.6,44.2 Z', f, 2.6) },
  afro: { label: 'Afro', back: f => shape(scallop(50.6, 42, 30.5, 28, 0, 360, 15, .14) + ' Z', f, 2.6), front: f => shape(scallop(50.6, 37, 19.4, 13, 180, 360, 7, .26) + ' C62,32 40,32 31.2,37 Z', f, 2.4) },
  long: { label: 'Long', back: f => shape('M30,44 C28.4,24 40,17.6 51,17.6 C62.6,17.6 73.2,24.6 71.4,44 L74,88 L62,88 L60.6,62 L41,62 L39.6,88 L27.4,88 Z', f) + line('M33,64 L32.4,84', 1.8) + line('M68.4,64 L69,84', 1.8), front: f => shape('M31.4,48 C30.4,30 40,23 51,23 C62,23 71,30 69.8,48 C64.4,40 57.6,33.2 50.4,31.2 C45.4,37.4 38.4,42.2 31.4,48 Z', f) },
  bun: { label: 'Bun', back: f => shape(scallop(51, 19.6, 7.6, 6.6, 0, 360, 8, .18) + ' Z', f, 2.4), front: f => shape('M31.6,46 C30.4,29 40,22 51,22 C62,22 71,29 69.6,46 C66,36.2 58,32 51,32 C44,32 35.4,36.2 31.6,46 Z', f) },
};

export const PARTS = { hair: HAIRS, eyes: EYES, brows: BROWS, nose: NOSES, mouth: MOUTHS, glasses: GLASSES, extras: EXTRAS };
export const DEFAULT_AVATAR = { hair: 'crop', fill: 'dots', eyes: 'dots', brows: 'arch', nose: 'hook', mouth: 'smile', glasses: 'none', extras: 'none', bg: BACKGROUNDS[0] };

export function cleanAvatar(p) {
  if (!p || typeof p !== 'object') return null;
  const out = { ...DEFAULT_AVATAR };
  for (const k of Object.keys(PARTS)) if (Object.hasOwn(PARTS[k], p[k])) out[k] = p[k];
  if (FILLS.includes(p.fill)) out.fill = p.fill;
  if (typeof p.bg === 'string' && /^#[0-9a-f]{6}$/i.test(p.bg)) out.bg = p.bg;
  return out;
}

export function avatarSVG(input, { title = 'Your profile picture', crop = false } = {}) {
  const p = cleanAvatar(input) || DEFAULT_AVATAR, hair = HAIRS[p.hair], extra = EXTRAS[p.extras], id = `avdots${++serial}`;
  const view = crop === 'wide' ? '2 0 96 96' : crop ? '13 9 74 74' : '0 0 100 100';
  const dots = `url(#${id})`, fill = p.fill === 'ink' ? INK : p.fill === 'white' ? PAPER : dots;
  return `<svg viewBox="${view}" xmlns="http://www.w3.org/2000/svg"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}>`
    + `<defs><pattern id="${id}" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="2.6" fill="${PAPER}" stroke="none"/><circle cx="1.3" cy="1.3" r=".72" fill="${INK}" stroke="none"/></pattern></defs>`
    + `<clipPath id="${id}c"><circle cx="50" cy="50" r="50"/></clipPath>`
    + (crop ? '' : `<circle cx="50" cy="50" r="50" fill="${p.bg}" stroke="none"/>`)
    // Heads fill most of the circle with a slight, friendly tilt.
    + `<g clip-path="url(#${id}c)"><g transform="translate(50 51) rotate(-4) scale(1.24) translate(-50 -51)">`
    + hair.back(fill)
    + line('M44.2,75 L43.6,88') + line('M57,75 L57.6,88')
    + shape('M33.6,49.6 C27.6,47.4 27,58.6 34.4,60', PAPER, 2.6) + shape('M67.6,49.6 C73.6,47.4 74.2,58.6 66.8,60', PAPER, 2.6)
    + shape('M32.4,46 C31.4,30 40.4,24.4 51,24.4 C62.6,24.4 70,32 68.8,47 C68,62.4 62.8,77.6 50.4,77.6 C38.4,77.6 33,62.6 32.4,46 Z', PAPER)
    + extra.under(dots) + hair.front(fill) + BROWS[p.brows].draw() + EYES[p.eyes].draw() + NOSES[p.nose].draw()
    + MOUTHS[p.mouth].draw() + extra.over() + GLASSES[p.glasses].draw() + '</g></g></svg>';
}

export function placeholderSVG(title = 'Add a profile picture') {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}><circle cx="50" cy="50" r="50" fill="#eceef3" stroke="none"/><circle cx="50" cy="42" r="16" fill="#c4c9d4" stroke="none"/><path d="M18,96 C20,74 34,66 50,66 C66,66 80,74 82,96 Z" fill="#c4c9d4" stroke="none"/></svg>`;
}

const pick = list => list[Math.floor(Math.random() * list.length)];
export function randomAvatar() {
  const key = k => pick(Object.keys(PARTS[k]));
  return { hair: key('hair'), fill: pick(FILLS), eyes: key('eyes'), brows: key('brows'), nose: key('nose'), mouth: key('mouth'), glasses: Math.random() < .65 ? 'none' : key('glasses'), extras: Math.random() < .5 ? 'none' : key('extras'), bg: pick(BACKGROUNDS) };
}

const TABS = [
  { id: 'hair', label: 'Hair' }, { id: 'eyes', label: 'Eyes' }, { id: 'brows', label: 'Brows' }, { id: 'nose', label: 'Nose' },
  { id: 'mouth', label: 'Mouth' }, { id: 'glasses', label: 'Glasses' }, { id: 'extras', label: 'Extras' }, { id: 'bg', label: 'Background' },
];
const BG_NAMES = ['White', 'Paper', 'Mist', 'Blue', 'Sun', 'Pink', 'Mint', 'Coral', 'Lilac'];
const FILL_LOOK = { dots: ['Dots', `radial-gradient(${INK} 34%, transparent 38%) 0 0/5px 5px, ${PAPER}`], ink: ['Ink', INK], white: ['Outline', PAPER] };

// Opens the maker. onSave(profile) receives the finished avatar; onRemove() clears it.
export function openAvatarMaker({ current, onSave, onRemove, closeIcon = '×', shuffleIcon = '' }) {
  let dialog = document.getElementById('avatarDialog');
  if (!dialog) { dialog = document.createElement('dialog'); dialog.id = 'avatarDialog'; dialog.className = 'avatar-dialog'; dialog.setAttribute('aria-labelledby', 'avatarTitle'); document.body.append(dialog); }
  let draft = cleanAvatar(current) || { ...DEFAULT_AVATAR }, tab = 'hair';
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="avatarTitle">Your profile picture</h2><button class="icon-button av-close" type="button" aria-label="Close">${closeIcon}</button></div>
  <div class="av-maker"><div class="av-stage"><div class="av-preview" aria-live="polite"></div><button class="av-shuffle" type="button">${shuffleIcon}<span>Shuffle</span></button></div>
  <div class="av-controls"><div class="av-tabs" role="tablist" aria-label="Parts">${TABS.map(t => `<button type="button" role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}</div><div class="av-panel" role="tabpanel"></div></div></div>
  <div class="av-actions">${current ? '<button class="text-button av-remove" type="button">Remove picture</button>' : '<span></span>'}<div><button class="secondary av-cancel" type="button">Cancel</button><button class="primary av-save" type="button">Save</button></div></div>`;
  const preview = dialog.querySelector('.av-preview'), panel = dialog.querySelector('.av-panel');
  const swatch = (key, value, label, look) => `<button type="button" class="av-swatch" style="--c:${look}" data-set="${key}" data-value="${value}" aria-label="${label}" aria-pressed="${draft[key] === value}"></button>`;
  const colours = () => `<div class="av-group"><p>Background colour</p><div class="av-swatches">${BACKGROUNDS.map((c, i) => swatch('bg', c, BG_NAMES[i], c)).join('')}</div></div>`;
  const fills = () => `<div class="av-group"><p>Fill</p><div class="av-swatches">${FILLS.map(v => swatch('fill', v, FILL_LOOK[v][0], FILL_LOOK[v][1])).join('')}</div></div>`;
  const options = (key, label) => `<div class="av-group">${label ? `<p>${label}</p>` : ''}<div class="av-options">${Object.entries(PARTS[key]).map(([id, part]) => `<button type="button" class="av-option" data-set="${key}" data-value="${id}" aria-pressed="${draft[key] === id}" aria-label="${part.label}">${avatarSVG({ ...draft, [key]: id }, { title: '', crop: key === 'hair' ? 'wide' : true })}<span>${part.label}</span></button>`).join('')}</div></div>`;
  const paint = () => {
    preview.innerHTML = avatarSVG(draft, { title: 'Preview of your profile picture' });
    dialog.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    panel.innerHTML = tab === 'bg' ? colours() : tab === 'hair' ? options('hair', 'Style') + fills() : options(tab);
    panel.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { const { set, value } = b.dataset; draft = { ...draft, [set]: value }; paint(); panel.querySelector(`[data-set="${set}"][data-value="${value}"]`)?.focus(); });
  };
  dialog.querySelectorAll('[data-tab]').forEach((b, i, all) => {
    b.onclick = () => { tab = b.dataset.tab; paint(); };
    b.onkeydown = e => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); const next = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; tab = next.dataset.tab; paint(); next.focus(); };
  });
  dialog.querySelector('.av-shuffle').onclick = () => { draft = randomAvatar(); paint(); };
  dialog.querySelector('.av-close').onclick = dialog.querySelector('.av-cancel').onclick = () => dialog.close();
  dialog.querySelector('.av-save').onclick = () => { onSave(cleanAvatar(draft)); dialog.close(); };
  const remove = dialog.querySelector('.av-remove');
  if (remove) remove.onclick = () => { onRemove(); dialog.close(); };
  paint();
  dialog.showModal();
  dialog.querySelector('[aria-selected="true"]').focus();
}
