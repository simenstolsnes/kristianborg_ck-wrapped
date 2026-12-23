import type { Toppliste, Wrapped } from '../src/typer.ts';

export const F = { p: '#016C66', s: '#A54F16', natt: '#03211F', dyp: '#014A46', mint: '#D3EBE5', mel: '#8FC4BB', gra: '#4E9A92' };
// Formatererne gjenbrukes, for de er dyre å lage og brukes i hvert bilde.
const tallformat = [0, 1, 2, 3].map(d => new Intl.NumberFormat('nb-NO', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const nf = (n: number, d = 0) => tallformat[d].format(n);
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const serie = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
export const og = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} og ${l.at(-1)}`;
export const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const datoformat = [false, true].map(ukedag => new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', timeZone: 'UTC', ...(ukedag && { weekday: 'long' }) }));
export const dato = (d: string, ukedag = false) => datoformat[+ukedag].format(new Date(d));
export const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Fornavn, med forbokstav i etternavnet når flere heter det samme. Til trange steder. */
export function korte(navn: string[], alle = navn): string[] {
  const for_ = (n: string) => n.split(' ')[0];
  return navn.map(n => {
    const like = alle.filter(x => x !== n && for_(x) === for_(n));
    if (!like.length) return for_(n);
    const e = n.split(' ').at(-1)!; let i = 1;
    while (i < e.length && like.some(x => x.split(' ').at(-1)!.startsWith(e.slice(0, i)))) i++;
    return `${for_(n)} ${e.slice(0, i)}${i < e.length ? '.' : ''}`;
  });
}

/** fokus er punktet i bildet som alltid skal synes, for eksempel «30% 50%». */
export interface Bilde { fil: string; fokus?: string; zoom?: number }
export interface Ctx {
  d: Wrapped; el: HTMLElement; rolig: boolean; bilde?: string; bilder?: Bilde[];
  q<T extends Element = HTMLElement>(s: string): T; qa<T extends Element = HTMLElement>(s: string): T[];
  /** Kjører hvert bilde så lenge siden vises. t er sekunder. */
  loop(f: (t: number) => void): void;
  /** Teller opp fra 60 %, eller fra «fra», og er skjult til den starter. Viser aldri 0 først. Sluttallet står alltid igjen, også når siden forlates. */
  tell(el: Element, n: number, o?: { d?: number; fra?: number; vent?: number; tid?: number; etter?: string }): void;
  anim(el: Element, fra: Keyframe | Keyframe[], ms: number, vent?: number, easing?: string): void;
  /** Kjøres når avsløring n vises. straks = true hopper rett til slutten. n = 0 kjøres bare når siden åpnes ferdig vist, altså bakover. */
  steg(n: number, f: (straks: boolean) => void): void;
}
export interface Side { id: string; /** Lys høyre halvdel på mørk side. */ delt?: boolean; tema: 'gronn' | 'natt' | 'dyp' | 'mint' | 'hvit'; kanVises?(d: Wrapped): boolean; html(c: Pick<Ctx, 'd' | 'bilde' | 'bilder'>): string; start?(c: Ctx): void }

/** Alle bak vinneren står fra start (steg 0) eller kommer på et eget steg. Vinnerne deler steg ved uavgjort. */
export function liste(t: Toppliste, fmt: (v: number) => string, o: { steg?: number; bak?: number; klasse?: string } = {}): string {
  return `<ol class="liste ${o.klasse ?? ''}">${t.rader.map((r, i) => {
    const s = r.plass === 1 ? o.steg : o.bak;
    return `<li class="${r.plass === 1 && o.klasse?.includes('vinner') ? 'en ' : ''}${s ? '' : 'inn'}" style="--d:${i + 1}" ${s ? `data-steg="${s}"` : ''}><span class="nr">${r.plass}</span><span class="n"><span class="tilpass">${esc(r.navn)}</span></span><span>${fmt(r.verdi)}</span></li>`;
  }).join('')}</ol>${t.utelatt ? `<p class="liten">Og ${t.utelatt} til på delt ${t.rader.at(-1)!.plass}. plass.</p>` : ''}`;
}

/* ---------- Rytteren ---------- */
export const rytter = (trikot: string, ramme = F.natt, stang = '#fff') => {
  const hjul = (x: number) => `<g class="hj" data-x="${x}"><circle cx="${x}" cy="110" r="27" fill="none" stroke="${ramme}" stroke-width="5"/>${[0, 60, 120].map(a => `<path d="M${x - 25} 110h50" stroke="${ramme}" stroke-width="1.3" transform="rotate(${a} ${x} 110)"/>`).join('')}</g>`;
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="b2" stroke="#7d5540" stroke-width="10"/>${hjul(42)}${hjul(152)}<path d="M42 110 90 112 134 72 80 68ZM80 68 90 112M78 60 80 68M68 59h20M132 62 137 76 152 110M132 62 146 62Q156 66 146 76" stroke="${stang}" stroke-width="5"/><circle cx="90" cy="112" r="8" stroke="${ramme}" stroke-width="4"/><path class="b1" stroke="#e9b08d" stroke-width="10"/><path class="sh" stroke="${ramme}" stroke-width="13"/><path d="M79 54 114 31" stroke="${trikot}" stroke-width="21"/><path d="M92 36 104 52" stroke="${F.s}" stroke-width="6" stroke-linecap="butt"/><path d="M116 33 128 52 146 63" stroke="#e9b08d" stroke-width="8"/><path d="M116 33 124 46" stroke="${trikot}" stroke-width="12"/><circle cx="131" cy="17" r="9" fill="#e9b08d"/><path d="M118 14Q122 1 135 3 146 6 145 14Z" fill="#fff" stroke="${F.natt}" stroke-width="2"/></g>`;
};
const deler = new WeakMap<Element, { b1: Element; b2: Element; sh: Element; hj: SVGElement[] }>();
export function traakk(g: Element, t: number, hjul = t) {
  const bein = (a: number) => {
    const x = 90 + 10 * Math.cos(a), y = 112 + 10 * Math.sin(a), dx = x - 78, dy = y - 58, k = Math.atan2(dy, dx) - Math.acos(Math.min(1, Math.hypot(dx, dy) / 68));
    return [78 + 34 * Math.cos(k), 58 + 34 * Math.sin(k), x, y];
  };
  let k = deler.get(g);
  if (!k) deler.set(g, k = { b1: g.querySelector('.b1')!, b2: g.querySelector('.b2')!, sh: g.querySelector('.sh')!, hj: [...g.querySelectorAll<SVGElement>('.hj')] });
  const a = bein(t), b = bein(t + Math.PI);
  k.b1.setAttribute('d', `M78 58 ${a[0]} ${a[1]} ${a[2]} ${a[3]}h7`); k.b2.setAttribute('d', `M78 58 ${b[0]} ${b[1]} ${b[2]} ${b[3]}h7`);
  k.sh.setAttribute('d', `M78 58 ${78 + (a[0] - 78) * .6} ${58 + (a[1] - 58) * .6}`);
  k.hj.forEach(w => w.setAttribute('transform', `rotate(${hjul * 110 % 360} ${w.dataset.x} 110)`));
}
/** Skrått regn som faller i ro når det skal være stille. */
export const regn = (n: number, b: number, h: number) => `<g class="regn" stroke="${F.mel}" stroke-width="3" stroke-linecap="round">${serie(n, i => { const x = (i * 197) % (b + 200), y = (i * 331) % h; return `<path data-y="${y}" d="M${x} 0l-14 44" transform="translate(0 ${y})" opacity="${.35 + (i % 4) * .15}"/>`; }).join('')}</g>`;
export function regnLoop(c: Ctx, sel: string, h: number) {
  const l = c.qa<SVGElement>(sel + ' path'), y = l.map(p => +p.dataset.y!);
  c.loop(t => l.forEach((p, i) => { const k = (y[i] + t * (620 + i % 3 * 90)) % (h + 60); p.setAttribute('transform', `translate(${-k * .3} ${k - 50})`); }));
}
