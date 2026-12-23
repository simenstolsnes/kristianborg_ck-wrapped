/**
 * Kontrollerer overgangene på en firedobbelt treg maskin: korte sidebytter, ingen nuller før det riktige tallet,
 * og at hver side ser lik ut når den er spilt av forlengs, som når du kommer baklengs til den.
 */
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { startVisning } from '../src/server.ts';

const rot = join(import.meta.dirname, '..'), url = await startVisning(rot, join(rot, 'data/syntetisk'), 5192);
const b = await chromium.launch({ channel: 'msedge' }), feil: string[] = [];
const ny = async () => { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', e => feil.push(e.message)); await p.goto(url); await p.waitForSelector('#scene[data-side]'); return p; };
const sett = (p: Page) => p.evaluate(() => { const s = [...document.querySelectorAll('.side')].at(-1)!; return { id: document.querySelector<HTMLElement>('#scene')!.dataset.side!, steg: document.querySelector<HTMLElement>('#scene')!.dataset.framdrift!, tekst: s.textContent!, igjen: s.getAnimations({ subtree: true }).filter(a => a.playState !== 'finished').length }; });

// Rett før en animasjon er ferdig, skal elementet stå der det blir stående. Ellers går den feil vei og hopper på plass.
const h = await ny(), sider = await h.locator('#linje i').count();
for (let i = 0; i < sider; i++) {
  if (i) await h.keyboard.press('ArrowDown');
  for (;;) {
    const r = await h.evaluate(() => {
      const s = [...document.querySelectorAll('.side')].at(-1)!, l = s.getAnimations({ subtree: true }).filter(a => Number.isFinite(Number(a.effect!.getComputedTiming().endTime)));
      const mal = l.map(a => (a.effect as KeyframeEffect).target as HTMLElement);
      const les = () => mal.map(e => { const c = getComputedStyle(e), m = new DOMMatrix(c.transform === 'none' ? '' : c.transform), f = (c.fill.match(/[\d.]+/g) ?? []).map(Number); return { o: +c.opacity, v: [+c.opacity * 100, m.a * 100, m.b * 100, m.d * 100, m.e, m.f, parseFloat(c.strokeDashoffset) * 100 || 0, ...f] }; });
      l.forEach(a => { a.pause(); a.currentTime = Number(a.effect!.getComputedTiming().endTime) - 1; });
      const foer = les(); l.forEach(a => a.finish()); const etter = les();
      const hopp = mal.filter((_, k) => (foer[k].o > .02 || etter[k].o > .02) && foer[k].v.some((x, n) => Math.abs(x - etter[k].v[n]) > 12)).map(e => e.id || e.getAttribute('class') || e.tagName);
      const d = document.querySelector<HTMLElement>('#scene')!.dataset; return { id: d.side!, steg: d.framdrift!, hopp: [...new Set(hopp)] };
    });
    if (r.hopp.length) feil.push(`${r.id} ${r.steg}: hopper på plass til slutt (${r.hopp.join(', ')})`);
    const [x, t] = r.steg.split('/'); if (x === t) break; await h.keyboard.press('Space');
  }
}
await h.close();
if (process.argv.includes('--hopp')) { console.log(feil.join('\n') || 'Ingen hopp.'); process.exit(feil.length ? 1 : 0); }

const p = await ny(), antall = await p.locator('#linje i').count();
await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
const maalt: string[] = [];
for (let i = 1; i < antall; i++) {
  const m = await p.evaluate(() => new Promise<{ id: string; bygg: number; verst: number; nuller: string[] }>(ok => {
    const t0 = performance.now(); dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); const bygg = Math.round(performance.now() - t0);
    let sist = t0, verst = 0; const nuller = new Set<string>(), id = document.querySelector<HTMLElement>('#scene')!.dataset.side!;
    const g = (n: number) => {
      if (n - t0 < 500) verst = Math.max(verst, n - sist); sist = n;
      if (id !== 'lengst') for (const e of document.querySelectorAll<HTMLElement>(`#s-${id} [id], #s-${id} .tall`)) if (/^0([,.]0)?( %)?$/.test(e.textContent!.trim())) nuller.add(e.id || e.className);
      if (n - t0 < 1600) requestAnimationFrame(g); else ok({ id, bygg, verst: Math.round(verst), nuller: [...nuller] });
    }; requestAnimationFrame(g);
  }));
  maalt.push(`${m.id} ${m.bygg}/${m.verst}`);
  if (m.bygg > 80) feil.push(`${m.id}: sidebyttet tok ${m.bygg} ms`);
  if (m.nuller.length) feil.push(`${m.id}: viste 0 først (${m.nuller})`);
}
await p.close();
if (process.argv.includes('--fart')) { console.log(maalt.join(', ')); console.log(feil.join('\n') || 'Alle sidebyttene er raske.'); process.exit(feil.length ? 1 : 0); }

// Forlengs mot baklengs. Sidene med evig bevegelse sammenlignes bare på tekst.
const LANGE = ['lengst', 'sacalobra'], lange = await (async () => { const q = await ny(), l: number[] = []; for (let i = 0; i < antall; i++) { if (LANGE.includes((await sett(q)).id)) l.push(i); await q.keyboard.press('ArrowDown'); } await q.close(); return l; })();
const evig = ['apning', 'kilometer', 'klubbvaer', 'allvaer', 'feltet', 'toppfart'], ko = Array.from({ length: antall }, (_, i) => i).sort((x, y) => Number(lange.includes(y)) - Number(lange.includes(x)));
await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async () => {
  const q = await ny();
  for (let i = ko.shift(); i !== undefined; i = ko.shift()) {
    await q.keyboard.press('Home'); for (let j = 0; j < i; j++) await q.keyboard.press('ArrowDown');
    let s = await sett(q);
    for (;;) {
      await q.waitForTimeout(LANGE.includes(s.id) ? 21_500 : 3900); s = await sett(q);
      if (s.igjen) feil.push(`${s.id} ${s.steg}: ${s.igjen} animasjoner ble ikke ferdige`);
      const [a, t] = s.steg.split('/'); if (a === t) break; await q.keyboard.press('Space');
    }
    const fram = await q.screenshot(), bort = i === antall - 1 ? ['Home', 'End'] : ['ArrowDown', 'ArrowLeft'];
    for (const k of bort) await q.keyboard.press(k);
    await q.waitForTimeout(3900); const bak = await sett(q);
    if (bak.tekst !== s.tekst) feil.push(`${s.id}: annen tekst forlengs enn baklengs`);
    if (!evig.includes(s.id)) {
      const ulikt = await q.evaluate(async ([x, y]) => {
        const les = async (d: string) => { const m = new Image(); m.src = `data:image/png;base64,${d}`; await m.decode(); const c = new OffscreenCanvas(m.width, m.height).getContext('2d')!; c.drawImage(m, 0, 0); return c.getImageData(0, 0, m.width, m.height).data; };
        const [f, g] = await Promise.all([les(x), les(y)]); let n = 0; for (let k = 0; k < f.length; k += 4) if (Math.abs(f[k] - g[k]) + Math.abs(f[k + 1] - g[k + 1]) + Math.abs(f[k + 2] - g[k + 2]) > 90) n++; return n;
      }, [fram.toString('base64'), (await q.screenshot()).toString('base64')]);
      if (ulikt > 300) feil.push(`${s.id}: ${ulikt} piksler er ulike forlengs og baklengs`);
    }
  }
}));
await b.close();
console.log(`Bygging/verste bilde i ms: ${maalt.join(', ')}`);
console.log(feil.length ? feil.join('\n') : 'Alle overgangene er i orden.');
process.exit(feil.length ? 1 : 0);
