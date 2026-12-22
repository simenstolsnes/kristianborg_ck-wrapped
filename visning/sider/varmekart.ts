import type { Wrapped } from '../../src/typer.ts';
import kart from '../kart.json';
import { EUROPARUTE, KOL, RAD, X, Y, bredde, flytt, nett, type Omraade } from '../nett.ts';
import { F, nf, type Side } from '../ramme.ts';

type Kart = NonNullable<Wrapped['varmekart']>;
interface Sted { fast: Omraade; o: Omraade; r: Kart['omraader'][number]; land: Path2D; lag: HTMLCanvasElement[]; glod: HTMLCanvasElement }
interface Kamera { x: number; y: number; b: number }
const HAV = '#021513', LAND = '#07403b', NIVAA = 5;
const TRINN = [[11, 122, 113], [35, 155, 144], [95, 186, 175], [161, 216, 208], [255, 255, 255]];
const bane = (l: number[][]) => { const p = new Path2D(); for (const r of l) { p.moveTo(X(r[0]), Y(r[1])); for (let i = 2; i < r.length; i += 2) p.lineTo(X(r[i]), Y(r[i + 1])); p.closePath(); } return p; };
const lerret = () => { const c = document.createElement('canvas'); c.width = KOL; c.height = RAD; return c; };

/** Hvert område tegnes én gang i fem lag, fra veier med få turer til de mest brukte. Da er zoomen bare flytting av ferdige bilder. */
function lagSted(r: Kart['omraader'][number]): Sted | null {
  const fast = (kart.omraader as unknown as Omraade[]).find(x => x.id === r.id); if (!fast) return null;
  const o = flytt(fast, r.utsnitt);
  const bilder = Array.from({ length: NIVAA }, () => new ImageData(KOL, RAD)), L = Math.log(1 + r.maks);
  let c = 0;
  for (let i = 0; i < r.celler.length; i += 2) {
    c += r.celler[i]; const v = (Math.log(1 + r.celler[i + 1]) / L) ** 1.7, n = Math.min(NIVAA - 1, Math.floor(v * NIVAA)), p = v * (NIVAA - 1), a = TRINN[Math.floor(p)], b = TRINN[Math.min(NIVAA - 1, Math.floor(p) + 1)], f = p % 1;
    bilder[n].data.set([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * f).concat(255), c * 4);
  }
  const lag = bilder.map(b => { const k = lerret(); k.getContext('2d')!.putImageData(b, 0, 0); return k; });
  const glod = lerret(), g = glod.getContext('2d')!; g.filter = 'blur(5px)'; lag.slice(2).forEach(k => g.drawImage(k, 0, 0));
  return { fast, o, r, land: bane(o.land), lag, glod };
}
let klar: { for: Kart; europa: Path2D; steder: Sted[] } | null = null;
const forbered = (v: Kart) => klar?.for === v ? klar : (klar = { for: v, europa: bane(kart.europa), steder: v.omraader.flatMap(r => lagSted(r) ?? []) });

/** Myk kamerabevegelse som zoomer ut og inn igjen (van Wijk og Nuij). */
function reise(a: Kamera, b: Kamera) {
  const r = 1.41, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-9) { const S = Math.log(b.b / a.b) / r; return { S: Math.abs(S), f: (t: number) => ({ x: b.x, y: b.y, b: a.b * Math.exp(r * t * S) }) }; }
  const v = (s: number) => { const n = (b.b ** 2 - a.b ** 2 + s * r ** 4 * d * d) / (2 * (s > 0 ? a.b : b.b) * r * r * d); return Math.log(Math.sqrt(n * n + 1) - n); }, r0 = v(1), S = (v(-1) - r0) / r;
  return { S, f: (t: number) => { const s = t * S, u = a.b / (r * r * d) * (Math.cosh(r0) * Math.tanh(r * s + r0) - Math.sinh(r0)); return { x: a.x + u * dx, y: a.y + u * dy, b: a.b * Math.cosh(r0) / Math.cosh(r * s + r0) }; } };
}

export const varmekart: Side[] = [{
  id: 'varmekart', tema: 'natt', kanVises: d => !!d.varmekart?.omraader.length,
  html: ({ d }) => {
    const v = d.varmekart!; forbered(v);
    return `<style>#s-varmekart .kred,#s-varmekart h2,#s-varmekart .under{text-shadow:0 0 14px #021513,0 0 5px #021513}#vskala{right:80px;bottom:34px;width:330px;font-size:26px;font-weight:600;text-shadow:0 0 8px #021513}#vskala i{display:block;height:15px;border-radius:8px;background:linear-gradient(90deg,#0b7a71,#239b90,#5fbaaf,#a1d8d0,#fff);margin-bottom:6px}#vskala span{display:flex;justify-content:space-between}</style>
      <canvas class="fyll" id="vkart" role="img" aria-label="Kart over hvor klubben har syklet"></canvas>
      <div id="vtekst"><h2 class="inn" id="vnavn">Hvor syklet vi?</h2><p class="under inn" id="vtall" style="--d:1;margin-top:14px">${nf(v.turer)} turer på kartet</p></div>
      <div class="abs" id="vskala" data-steg="1"><i></i><span><b>Få turer</b><b>Mange turer</b></span></div>
      <p class="kred">Uten private turer. Start og slutt er skjult.</p>`;
  },
  start(c) {
    const v = c.d.varmekart!, { europa, steder } = forbered(v), e = c.q<HTMLCanvasElement>('#vkart'), g = e.getContext('2d')!;
    let f = 0;
    const skarp = () => { const ny = Math.min(2.4, Math.max(1, document.querySelector('#scene')!.getBoundingClientRect().width / 1600 * devicePixelRatio)); if (ny === f) return false; f = ny; e.width = 1600 * f; e.height = 900 * f; return true; };
    skarp();
    const sor = Math.min(34.5, ...steder.map(s => s.o.lat - 2)), hoy = Y(sor) - Y(65);
    const syn = (n: number): Kamera => { if (!n) return { x: X(3), y: (Y(sor) + Y(65)) / 2, b: hoy * 16 / 9 }; const { o } = steder[n - 1], b = bredde(o); return { x: X(o.lon) - b * .07, y: Y(o.lat), b }; };
    let kam = syn(0), nr = 0, varme = 1, tur: { t0: number; T: number; f: (t: number) => Kamera } | null = null, naa = 0;
    const klem = (x: number) => Math.min(1, Math.max(0, x));

    const tegn = () => {
      const k = 1600 / kam.b, px = (lon: number, lat: number) => [(X(lon) - kam.x) * k + 800, (Y(lat) - kam.y) * k + 450];
      const verden = () => g.setTransform(k * f, 0, 0, k * f, (800 - kam.x * k) * f, (450 - kam.y * k) * f), scene = () => g.setTransform(f, 0, 0, f, 0, 0);
      scene(); g.globalAlpha = 1; g.fillStyle = HAV; g.fillRect(0, 0, 1600, 900); verden(); g.fillStyle = LAND; g.fill(europa, 'evenodd');
      const naer = steder.map(s => { const [mx, my] = px(s.o.lon, s.o.lat); return Math.abs(mx - 800) > 6000 || Math.abs(my - 450) > 5000 ? 0 : klem((bredde(s.o) * 4 / kam.b - 1) / 1.4); });
      // Alt land først, for naboområdene overlapper.
      verden(); steder.forEach((s, i) => { if (!naer[i]) return; const [v0, s0, o0, n0] = s.o.boks; g.fillStyle = HAV; g.fillRect(X(v0), Y(n0), X(o0 - v0), Y(s0) - Y(n0)); g.fillStyle = LAND; g.fill(s.land, 'evenodd'); });
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      steder.forEach((s, i) => {
        const vis = i === nr - 1 ? varme : i === nr - 2 ? 1 - varme : 0; if (!naer[i] || !vis) return;
        const n = nett(s.o);
        // Lagene tennes etter tur, så de mest brukte veiene lyser opp til slutt.
        s.lag.forEach((l, j) => { g.globalAlpha = klem(vis * (NIVAA + 1) - j) * naer[i]; if (g.globalAlpha) g.drawImage(l, n.x, n.y, n.rute * KOL, n.rute * RAD); });
        g.globalAlpha = .55 * klem(vis * 3 - 2) * naer[i]; if (g.globalAlpha) { g.globalCompositeOperation = 'lighter'; g.drawImage(s.glod, n.x, n.y, n.rute * KOL, n.rute * RAD); g.globalCompositeOperation = 'source-over'; }
        g.globalAlpha = 1;
      });
      scene(); g.textBaseline = 'middle'; g.lineJoin = 'round';
      const skrift = (t: string, x: number, y: number, str: number, just: CanvasTextAlign = 'left') => { g.font = `600 ${str}px Barlow,sans-serif`; g.textAlign = just; g.lineWidth = 5; g.strokeStyle = '#021513'; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); };
      const merke = (x: number, y: number, r: number) => { g.fillStyle = F.s; g.strokeStyle = '#fff'; g.lineWidth = r * .45; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); };
      const ute = klem(kam.b / X(14) - 1);
      if (ute) {
        g.globalAlpha = ute;
        const glod = (x: number, y: number, r: number) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, '#c3e7e1'); s.addColorStop(.3, '#8fc4bbcc'); s.addColorStop(1, '#3fab9f00'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
        for (const [kx, ky, n] of v.europa) { const [x, y] = px((kx + .5) * EUROPARUTE, (ky + .5) * EUROPARUTE); glod(x, y, Math.min(16, 6 + Math.sqrt(n) * 1.5)); }
        const navn = steder.map(s => { const [x, y] = px(s.fast.lon, s.fast.lat), r = Math.min(64, 14 + Math.sqrt(s.r.turer) * 1.7); glod(x, y, r); return { s, x, y, r, ty: y, vest: s.fast.lat > 55 && s.fast.lon < 7 }; });
        // Vestkysten får navnene ute i havet til venstre, resten til høyre. Like lang avstand, og en strek viser hvilken prikk navnet hører til.
        for (const vest of [true, false]) { let under = -99; for (const m of navn.filter(m => m.vest === vest).sort((a, b) => a.y - b.y)) { m.ty = Math.max(m.y, under); under = m.ty + 46; } }
        for (const m of navn) {
          const d = m.vest ? -1 : 1, tx = m.x + d * (m.vest ? 84 : 62);
          g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tx - d * 22, m.ty); g.lineTo(tx - d * 9, m.ty); g.stroke();
          merke(m.x, m.y, 7); skrift(m.s.fast.navn, tx, m.ty, 34, m.vest ? 'right' : 'left');
        }
      }
      if (nr && !tur || nr && varme > .02) {
        g.globalAlpha = klem(varme * 3); const { o } = steder[nr - 1];
        // De viktigste stedene står først. Et navn som ville havnet oppå et annet, eller oppå tekst, sløyfes.
        const brukt: number[][] = [[0, 0, 760, 270], [0, 800, 640, 900], [1130, 780, 1600, 900], [1380, 0, 1600, 90]];
        for (const [navn, la, lo] of o.steder) {
          const [x, y] = px(lo, la); g.font = '600 28px Barlow,sans-serif'; const b = [x - 14, y - 20, x + 24 + g.measureText(navn).width, y + 20];
          if (b[0] < 30 || b[1] < 60 || b[2] > 1570 || b[3] > 870 || brukt.some(a => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])) continue;
          brukt.push(b); merke(x, y, 9); skrift(navn, x + 19, y - 2, 28);
        }
      }
      g.globalAlpha = 1;
    };
    const ferdig = () => { tur = null; kam = syn(nr); varme = 1; tegn(); };
    tegn();
    // Fullskjerm endrer størrelsen. Da tegnes kartet på nytt, så det ikke blir uskarpt.
    const endret = () => { if (!e.isConnected) removeEventListener('resize', endret); else if (skarp()) tegn(); };
    addEventListener('resize', endret);
    c.loop(t => {
      naa = t; if (!tur) return;
      const u = klem((t - tur.t0) / tur.T); kam = tur.f(u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2); varme = klem((t - tur.t0 - tur.T) / 1.3);
      if (varme >= 1) ferdig(); else tegn();
    });
    steder.forEach(({ o, r }, i) => c.steg(i + 1, straks => {
      nr = i + 1; c.q('#vnavn').textContent = o.navn; c.q('#vtall').textContent = `${nf(r.turer)} turer, ${r.ryttere} ryttere`;
      if (straks) return ferdig();
      const s = reise(kam, syn(nr)), T = Math.min(2.2, Math.max(1, s.S * .4)); tur = { t0: naa, T, f: s.f }; varme = 0;
      c.anim(c.q('#vtekst'), { opacity: 0 }, 500, T * 1000 - 400);
    }));
  },
}];
