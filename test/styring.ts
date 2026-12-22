/** Kontrollerer styringen: rask blaing, avsløringer og redusert bevegelse skal ende med samme ferdige tall. */
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { startVisning } from '../src/server.ts';

const rot = join(import.meta.dirname, '..'), url = await startVisning(rot, join(rot, 'data/syntetisk'), 5191);
const b = await chromium.launch({ channel: 'msedge' }), feil: string[] = [];
const ny = async (reducedMotion: 'reduce' | 'no-preference') => { const s = await (await b.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion })).newPage(); s.on('pageerror', e => feil.push(e.message)); await s.goto(url); await s.waitForSelector('#scene[data-side]'); return s; };
const les = (s: Page) => s.evaluate(() => { const e = document.querySelector<HTMLElement>('#scene')!, l = document.querySelectorAll('.side'); return { id: e.dataset.side!, steg: e.dataset.framdrift!, tekst: l[l.length - 1].textContent! }; });
const lik = (navn: string, a: unknown, f: unknown) => { if (a !== f) feil.push(`${navn}: fikk ${String(a).slice(0, 300)}, ventet ${String(f).slice(0, 300)}`); };

// Fasit: mellomrom hele veien gjennom, uten bevegelse.
const r = await ny('reduce'), fasit: { id: string; tekst: string }[] = [];
for (let i = 0; i < 100; i++) {
  const n = await les(r), [a, t] = n.steg.split('/').map(Number);
  if (a === t) { fasit.push(n); if (n.id === 'feltet') break; }
  await r.keyboard.press('Space');
}
lik('mellomrom når siste side', fasit.at(-1)?.id, 'feltet');

const s = await ny('no-preference'), n = fasit.length;
for (let i = 0; i < n + 3; i++) await s.keyboard.press('ArrowDown');
lik('stopper på siste side', (await les(s)).id, 'feltet');
for (let i = 0; i < n + 3; i++) await s.keyboard.press('PageUp');
lik('stopper på første side', (await les(s)).id, fasit[0].id);
await s.keyboard.press('PageDown'); lik('Page Down går videre når det ikke er svar', (await les(s)).id, fasit[1].id);
await s.waitForTimeout(1000); lik('gamle sider ryddes bort', await s.locator('.side').count(), 1);
await s.close();

// Alle måtene å gå videre på skal vise hvert svar før neste side, og alt avslørt skal faktisk synes.
const maater: [string, (p: Page) => Promise<void>][] = [['høyre pil', p => p.keyboard.press('ArrowRight')], ['Page Down', p => p.keyboard.press('PageDown')], ['klikk', p => p.mouse.click(1500, 60)]];
await Promise.all(maater.map(async ([navn, videre]) => {
  const p = await ny('no-preference');
  for (const f of fasit) {
    let x = await les(p); lik(`${navn}: side`, x.id, f.id); if (x.id !== f.id) return;
    const t = +x.steg.split('/')[1]; lik(`${navn}: ${f.id} starter skjult`, x.steg, `0/${t}`);
    for (let k = 1; k <= t; k++) { await videre(p); x = await les(p); lik(`${navn}: ${f.id} svar ${k}`, `${x.id} ${x.steg}`, `${f.id} ${k}/${t}`); }
    if (t) {
      await p.waitForTimeout(900);
      lik(`${navn}: ${f.id} skjulte svar`, await p.evaluate(() => { const s = [...document.querySelectorAll('.side')].at(-1)!; return [...s.querySelectorAll('[data-steg]:not(.h)')].filter(e => getComputedStyle(e).opacity !== '1').length + s.querySelectorAll('.kort:not(.snudd)').length; }), 0);
    }
    if (f.id !== 'feltet') await videre(p);
  }
}));
const kort = await ny('no-preference');
while ((await les(kort)).id !== 'startnumre') await kort.keyboard.press('ArrowDown');
await kort.waitForTimeout(1500);
const snudd = () => kort.evaluate(() => [...document.querySelectorAll('.kort')].map(e => +e.classList.contains('snudd')).join(''));
const klikk = async (i: number) => { const r = (await kort.locator('.kort').nth(i).boundingBox())!; await kort.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await kort.waitForTimeout(900); };
await klikk(2); lik('klikk på kort 3', await snudd(), '0010');
await klikk(2); lik('nytt klikk på snudd kort', await snudd(), '0010');
await kort.keyboard.press('ArrowRight'); lik('høyre pil tar første skjulte', await snudd(), '1010');
await klikk(3); await klikk(1); lik('alle kort', await snudd(), '1111');
await klikk(0); lik('klikk når alt er vist', (await les(kort)).id, fasit[fasit.findIndex(f => f.id === 'startnumre') + 1].id);

// Bla fort fram og tilbake, land baklengs på siden, og sammenlign ferdig tekst med fasiten.
const ko = fasit.map((_, i) => i).slice(0, -1);
await Promise.all([1, 2, 3, 4, 5].map(async () => {
  const p = await ny('no-preference');
  for (let i = ko.shift(); i !== undefined; i = ko.shift()) {
    await p.keyboard.press('Home'); for (let k = 0; k <= i; k++) await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(3700);
    const x = await les(p); lik(`${fasit[i].id} baklengs, side`, x.id, fasit[i].id); lik(`${fasit[i].id} baklengs, tekst`, x.tekst, fasit[i].tekst);
  }
}));
await b.close();
console.log(feil.length ? feil.join('\n') : `Styringen virker på alle ${n} sider.`);
process.exit(feil.length ? 1 : 0);
