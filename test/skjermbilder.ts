/**
 * Skjermbilder av alle sidene i 1920 × 1080, bare med syntetiske data. Sjekker også avkuttet, for liten og overlappende tekst.
 * --data og --ut bruker en annen datamappe. --skala 2 gir 4K. --sider a,b tar bare noen sider. --mangler a,b er sider som skal hoppes over.
 */
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { startVisning } from '../src/server.ts';

const rot = join(import.meta.dirname, '..'), { values: v } = parseArgs({ options: { data: { type: 'string' }, ut: { type: 'string' }, skala: { type: 'string' }, sider: { type: 'string' }, mangler: { type: 'string' }, port: { type: 'string' } } });
const ut = resolve(rot, v.ut ?? 'skjermbilder'), data = resolve(rot, v.data ?? 'data/syntetisk'), skala = Number(v.skala ?? 1), mangler = v.mangler?.split(',') ?? [];
if (JSON.parse(readFileSync(join(data, 'wrapped.json'), 'utf8')).meta.syntetisk !== true) throw new Error('Skjermbilder tas bare av syntetiske data.');
rmSync(ut, { recursive: true, force: true }); mkdirSync(ut, { recursive: true });
const url = await startVisning(rot, data, Number(v.port ?? 5190));
const konfig = JSON.parse(readFileSync(join(rot, 'sider.config.json'), 'utf8')); konfig.sider.forEach((s: { paa: boolean }) => { s.paa = true; });
const ider: string[] = konfig.sider.map((s: { id: string }) => s.id);
const b = await chromium.launch({ channel: 'msedge' });
const LANGE = ['lengst', 'sacalobra'], feil: string[] = [], ko = (v.sider?.split(',') ?? [...ider]).sort((x, y) => Number(LANGE.includes(y)) - Number(LANGE.includes(x))); // De lengste sidene først.

const sjekk = () => {
  const ut: string[] = [], scene = document.querySelector('#scene')!, k = scene.getBoundingClientRect().width / 1600, side = document.querySelector('.side:last-of-type')!, bokser: { t: string; e: Element; r: DOMRect }[] = [];
  const gang = document.createTreeWalker(side, NodeFilter.SHOW_TEXT);
  while (gang.nextNode()) {
    const n = gang.currentNode, e = n.parentElement!, t = n.textContent!.trim();
    if (!t || e.closest('style,.rull') || e.closest('[data-steg]:not(.vist)')) continue;
    if (e.closest('.kort')) { const bak = !!e.closest('.bak'); if (bak !== e.closest('.kort')!.classList.contains('snudd')) continue; }
    let synlig = 1; for (let x: Element | null = e; x; x = x.parentElement) synlig *= Number(getComputedStyle(x).opacity);
    if (synlig < .3) ut.push(`usynlig tekst: ${t}`);
    const o = document.createRange(); o.selectNodeContents(n); const r = o.getBoundingClientRect(); if (!r.width) continue;
    const svg = e.closest('svg') as SVGSVGElement | null, px = parseFloat(getComputedStyle(e).fontSize) * (svg && e instanceof SVGElement ? (e as unknown as SVGGraphicsElement).getScreenCTM()!.a / k : 1);
    if (px < 25.5) ut.push(`liten tekst ${px.toFixed(0)} px: ${t}`);
    if (r.left < 10 * k || r.right > 1590 * k || r.top < 0 || r.bottom > 900 * k) ut.push(`utenfor flaten: ${t}`);
    bokser.push({ t, e, r });
  }
  if (!(k > 0) || bokser.length < 2) ut.push('siden er tom');
  bokser.forEach((a, i) => bokser.slice(i + 1).forEach(c => {
    if (a.e.contains(c.e) || c.e.contains(a.e)) return;
    const ho = (r: DOMRect) => r.height * .14; // Luft over og under sifrene.
    const x = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left), y = Math.min(a.r.bottom - ho(a.r), c.r.bottom - ho(c.r)) - Math.max(a.r.top + ho(a.r), c.r.top + ho(c.r));
    if (x > 6 * k && y > .12 * Math.min(a.r.height, c.r.height)) ut.push(`overlapp: «${a.t}» og «${c.t}»`);
  }));
  side.querySelectorAll<HTMLElement>('.tilpass').forEach(e => { if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + parseFloat(getComputedStyle(e).fontSize) * .2) ut.push(`avkuttet: ${e.textContent}`); });
  side.querySelectorAll<HTMLElement>('.sladd').forEach(e => { const n = e.parentElement!.querySelector<HTMLElement>('.tilpass')!; if (n.scrollHeight * 1.12 > e.offsetHeight) ut.push(`navnet stikker ut av sladden: ${n.textContent}`); });
  return ut;
};
async function arbeider() {
  const kontekst = await b.newContext({ viewport: { width: 1920 * skala, height: 1080 * skala } }), s = await kontekst.newPage(); let na = '';
  s.on('pageerror', e => feil.push(`${na}: ${e.message}`));
  await s.route('**/sider.config.json', r => r.fulfill({ json: konfig }));
  // Alt som ikke er lokalt, stoppes og regnes som feil.
  await s.route(u => !['localhost', '127.0.0.1'].includes(u.hostname) && !u.protocol.startsWith('data'), r => { feil.push(`${na}: nettkall til ${new URL(r.request().url()).hostname}`); return r.abort(); });
  for (let id = ko.shift(); id; id = ko.shift()) {
    na = id; const nr = String(ider.indexOf(id) + 1).padStart(2, '0');
    await s.goto('about:blank'); await s.goto(`${url}#${id}`);
    await s.waitForFunction(() => document.querySelector<HTMLElement>('#scene')?.dataset.side, null, { timeout: 20000 });
    if (await s.getAttribute('#scene', 'data-side') !== id) { if (!mangler.includes(id)) feil.push(`${id}: siden ble hoppet over`); continue; }
    if (mangler.includes(id)) feil.push(`${id}: siden skulle vært hoppet over`);
    await s.waitForTimeout(LANGE.includes(id) ? 21500 : 4500);
    const antall = Number((await s.getAttribute('#scene', 'data-framdrift'))!.split('/')[1]);
    for (let i = 0; i <= antall; i++) {
      if (i) { await s.keyboard.press('Space'); await s.waitForTimeout(i === antall || id === 'raskest' || id === 'varmekart' ? 3600 : 1300); }
      await s.screenshot({ path: join(ut, `${nr}-${id}-${i}.png`) });
      feil.push(...(await s.evaluate(sjekk)).map(f => `${id} (steg ${i}): ${f}`));
    }
  }
}
await Promise.all([1, 2, 3, 4, 5, 6].map(arbeider));
await b.close();
console.log(feil.length ? [...new Set(feil)].join('\n') : 'Ingen feil funnet.');
process.exit(feil.length ? 1 : 0);
