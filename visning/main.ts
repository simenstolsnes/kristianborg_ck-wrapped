import type { Wrapped } from '../src/typer.ts';
import type { Ctx, Side } from './ramme.ts';
import { type Bilde, nf } from './ramme.ts';
import { sider as alle } from './sider/alle.ts';

interface Oppsett { sider: { id: string; paa: boolean; bilde?: string; bilder?: Bilde[] }[] }
const scene = document.querySelector<HTMLElement>('#scene')!;
const media = matchMedia('(prefers-reduced-motion: reduce)');
const hent = async <T>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json() as Promise<T>; };

function tilpassSkjerm() {
  const k = Math.min(innerWidth / 1600, innerHeight / 900);
  scene.style.transform = `translate(${(innerWidth - 1600 * k) / 2}px,${(innerHeight - 900 * k) / 2}px) scale(${k})`;
}
/** Krymper lange navn til de får plass, men aldri under 26 px. */
function tilpassTekst(el: HTMLElement) {
  for (const e of el.querySelectorAll<HTMLElement>('.tilpass')) {
    const maks = parseFloat(getComputedStyle(e).fontSize), passer = (s: number) => { e.style.fontSize = `${s}px`; return e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + s * .16; };
    if (maks <= 26 || passer(maks)) continue;
    let lav = 26, hoy = maks; while (hoy - lav > 1) { const m = Math.floor((lav + hoy) / 2); if (passer(m)) lav = m; else hoy = m; }
    e.style.fontSize = `${lav}px`;
  }
}

async function start() {
  const [d, oppsett] = await Promise.all([hent<Wrapped>('/wrapped.json'), hent<Oppsett>('/sider.config.json')]);
  await Promise.all(['500 32px Barlow', '600 32px Barlow', '400 32px Barlow', '800 32px "Barlow Condensed"', 'italic 800 32px "Barlow Condensed"'].map(f => document.fonts.load(f, 'Åæø')));
  const sider = oppsett.sider.filter(s => s.paa).flatMap(s => {
    const side = alle.find(x => x.id === s.id);
    if (!side) { console.warn(`Ukjent side i sider.config.json: ${s.id}`); return []; }
    if (side.kanVises && !side.kanVises(d)) { console.warn(`Siden «${s.id}» mangler data og hoppes over.`); return []; }
    return [{ side, bilde: s.bilde, bilder: s.bilder }];
  });
  scene.innerHTML = `<div id="linje">${sider.map(() => '<i></i>').join('')}</div><div id="prikker"></div>${d.meta.syntetisk ? '<div id="merke">Eksempeldata</div>' : ''}`;
  const pinner = [...scene.querySelectorAll('#linje i')], prikker = scene.querySelector<HTMLElement>('#prikker')!, merke = scene.querySelector<HTMLElement>('#merke');
  // Alt bygges og tilpasses på forhånd, så et sidebytte bare setter inn ferdig innhold.
  const lagSide = (i: number) => { const el = document.createElement('section'); el.className = `side ${sider[i].side.tema}`; el.id = `s-${sider[i].side.id}`; return el; };
  const ferdigHtml = sider.map(({ side, bilde, bilder }, i) => {
    const el = lagSide(i); el.style.visibility = 'hidden'; el.innerHTML = side.html({ d, bilde, bilder }); scene.append(el); tilpassTekst(el); const h = el.innerHTML; el.remove(); return h;
  });
  const last = sider.flatMap(s => [s.bilde, ...s.bilder?.map(b => b.fil) ?? []]).filter(f => !!f).map(f => Object.assign(new Image(), { src: `/bilder/${encodeURIComponent(f!)}` })); last.forEach(b => void b.decode().catch(() => {}));
  let nr = -1, vist = new Set<number>(), antallSteg = 0, rydd = () => {}, visSteg = (_n: number, _straks: boolean) => {};

  function gaTil(i: number, ferdig: boolean) {
    if (i < 0 || i >= sider.length || i === nr) return;
    rydd();
    scene.querySelectorAll('.side').forEach((s, k, l) => k < l.length - 1 && s.remove());
    const gammel = scene.querySelector('.side'), { side, bilde } = sider[i], bakover = i < nr;
    nr = i; vist = new Set();
    const el = lagSide(i); if (gammel) el.classList.add('ny'); if (bakover) el.classList.add('bak');
    scene.insertBefore(el, scene.firstChild!.nextSibling === null ? null : scene.querySelector('#linje'));
    const { ctx, slutt, kjorSteg } = lagKontekst(d, el, gammel ? OVERGANG : 0, bilde);
    el.innerHTML = ferdigHtml[i]; side.start?.(ctx);
    antallSteg = Math.max(0, ...[...el.querySelectorAll<HTMLElement>('[data-steg]')].map(e => +e.dataset.steg!), ...kjorSteg.keys());
    visSteg = (n, straks) => {
      el.classList.toggle('straks', straks);
      el.querySelectorAll(`[data-steg="${n}"]`).forEach(e => e.classList.add('vist'));
      kjorSteg.get(n)?.forEach(f => f(straks || media.matches));
    };
    rydd = slutt;
    if (gammel) { const t = setTimeout(() => { gammel.remove(); el.classList.remove('ny', 'bak'); }, OVERGANG + 50); if (media.matches) { clearTimeout(t); gammel.remove(); } }
    const farge = side.tema === 'mint' || side.tema === 'hvit' ? '#03211F' : '#fff';
    for (const e of [pinner[0].parentElement!, prikker, merke]) if (e) e.style.color = farge;
    pinner.forEach((p, k) => { p.classList.toggle('f', k <= i); (p as HTMLElement).style.color = side.delt && k >= pinner.length / 2 ? '#03211F' : ''; });
    if (side.delt) prikker.style.color = '#03211F';
    if (ferdig) kjorSteg.get(0)?.forEach(f => f(true));
    if (ferdig) for (let n = 1; n <= antallSteg; n++) { vist.add(n); visSteg(n, true); }
    tegnPrikker(); scene.dataset.side = side.id;
  }
  const tegnPrikker = () => { prikker.innerHTML = '<i></i>'.repeat(antallSteg - vist.size); scene.dataset.framdrift = `${vist.size}/${antallSteg}`; };
  const vis = (n: number) => { vist.add(n); visSteg(n, false); tegnPrikker(); };
  /** Viser neste svar, eller neste side når alt er vist. */
  const videre = () => { for (let n = 1; n <= antallSteg; n++) if (!vist.has(n)) return vis(n); gaTil(nr + 1, false); };

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'b' || k === 'B' || k === '.') videre(); // B og punktum er «svart skjerm» på mange klikkere.
    else if (k === 'ArrowDown') gaTil(nr + 1, false);
    else if (k === 'ArrowLeft' || k === 'PageUp') gaTil(nr - 1, true);
    else if (k === 'Home') gaTil(0, false); else if (k === 'End') gaTil(sider.length - 1, true);
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
    else return;
    e.preventDefault();
  });
  addEventListener('click', e => { // Klikk på et kort snur det kortet. Klikk ellers går videre.
    const n = Number((e.target as Element).closest<HTMLElement>('[data-klikk]')?.dataset.klikk ?? 0);
    if (n && !vist.has(n)) vis(n); else if (!n || vist.size === antallSteg) videre();
  });
  let skjul = 0; addEventListener('mousemove', () => { document.body.style.cursor = ''; clearTimeout(skjul); skjul = window.setTimeout(() => { document.body.style.cursor = 'none'; }, 2000); });
  const fra = sider.findIndex(s => s.side.id === location.hash.slice(1));
  gaTil(Math.max(0, fra), false);
}

/** Så lenge varer sidebyttet i stil.css. Animasjonene på siden starter først etterpå. */
const OVERGANG = 450;
function lagKontekst(d: Wrapped, el: HTMLElement, utsett: number, bilde?: string) {
  const slutter: (() => void)[] = [], kjorSteg = new Map<number, ((s: boolean) => void)[]>(), rolig = media.matches; let aktiv = true;
  const klar = performance.now() + utsett;
  const hvert = (f: (ms: number) => boolean) => { // Går til f gir false eller siden forlates.
    const t0 = Math.max(performance.now(), klar), g = (n: number) => { if (aktiv && (n < t0 || f(n - t0))) requestAnimationFrame(g); };
    if (f(0)) requestAnimationFrame(g); // Startbildet tegnes med en gang, så ingenting hopper.
  };
  const teller = new Map<Element, () => void>();
  const ctx: Ctx = {
    d, el, rolig, bilde,
    q: <T extends Element>(s: string) => el.querySelector<T>(s)!, qa: <T extends Element>(s: string) => [...el.querySelectorAll<T>(s)],
    loop(f) { if (!rolig) hvert(ms => { f(ms / 1000); return true; }); },
    tell(e, n, { d: des = 0, fra, vent = 0, tid = 1500, etter = '' } = {}) {
      const sett = (x: number) => { e.textContent = nf(x, des) + etter; };
      teller.get(e)?.(); sett(n); if (rolig) return;
      const start = fra ?? Math.max(n * .6, Math.min(n, des ? .1 : 1)); let ferdig = false;
      const slutt = () => { if (!ferdig) { ferdig = true; clearTimeout(vakt); sett(n); } };
      // Klokka passer på at sluttallet kommer, også om nettleseren slutter å tegne bilder.
      const vakt = setTimeout(slutt, Math.max(0, klar - performance.now()) + vent + tid + 100);
      teller.set(e, slutt); slutter.push(slutt);
      if (fra === undefined) ctx.anim(e, { opacity: 0 }, 250, vent);
      hvert(ms => { if (ferdig) return false; const k = Math.max(0, ms - vent) / tid; if (k >= 1) { slutt(); return false; } sett(start + (n - start) * (1 - (1 - k) ** 4)); return true; });
    },
    // Uten offset 0 tolkes ett enkelt bilde som slutten, og animasjonen går feil vei.
    anim(e, fra, ms, vent = 0, easing = 'cubic-bezier(.2,.9,.3,1)') { if (!rolig) { const a = e.animate(Array.isArray(fra) ? fra : [{ ...fra, offset: 0 }], { duration: ms, delay: vent + Math.max(0, klar - performance.now()), easing, fill: 'backwards' }); slutter.push(() => a.cancel()); } },
    steg(n, f) { kjorSteg.set(n, [...kjorSteg.get(n) ?? [], f]); },
  };
  return { ctx, kjorSteg, slutt: () => { aktiv = false; slutter.forEach(f => f()); } };
}

addEventListener('resize', tilpassSkjerm); tilpassSkjerm();
start().catch(() => { scene.innerHTML = '<section class="side natt"><h2>Fant ikke tallene</h2><p class="under" style="margin-top:30px">Kjør «node klubb.ts beregn», og start visningen på nytt.</p></section>'; });
export type { Side };
