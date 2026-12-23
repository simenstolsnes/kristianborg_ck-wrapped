import { F, MND, dato, esc, korte, nf, type Side } from '../ramme.ts';
import { uke } from '../../src/sacalobra.ts';

const TALL = ['Ingen', 'Én', 'To', 'Tre', 'Fire', 'Fem', 'Seks', 'Sju', 'Åtte', 'Ni', 'Ti', 'Elleve', 'Tolv'], LOPSTID = 16, TOPP = 266;
const klokke = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Raskere er grønt og har minus. Tregere og likt er dempet, så gevinsten er det som synes. */
export const forskjell = (tid: number, mot: number | null) => mot === null ? { t: '', bedre: false } : { t: tid === mot ? 'lik' : (tid < mot ? '−' : '+') + klokke(Math.abs(tid - mot)), bedre: tid < mot };
/** Fullt navn der det får plass, ellers fornavnet. */
const navn = (r: { navn: string }, alle: string[]) => esc(r.navn.length > 22 ? korte([r.navn], alle)[0] : r.navn);
const hoyde = (n: number) => Math.min(41, Math.floor(574 / n));

export const sacalobra: Side[] = [{
  id: 'formtopp', tema: 'mint', kanVises: d => !!d.sacalobra,
  html: ({ d }) => {
    const s = d.sacalobra!, l = [...s.ryttere].sort((a, b) => a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : b.eftp - a.eftp), n = l[0].uker.length, H = hoyde(l.length), B = 940 / n;
    return `<style>#s-formtopp .rad{left:80px;right:80px;height:${H}px;display:grid;grid-template-columns:240px 940px 1fr;align-items:center}#s-formtopp .rad b{font:800 32px/1 "Barlow Condensed",sans-serif;white-space:nowrap}#s-formtopp .rad .tilpass{width:225px}#s-formtopp .uker{display:flex;align-items:flex-end;gap:3px;height:${H - 6}px}#s-formtopp .uker i{flex:1;background:var(--mel);border-radius:2px 2px 0 0;transition:background .5s}#s-formtopp.avslort .uker .topp{background:var(--s)}#s-formtopp.straks .uker i{transition:none}#s-formtopp .res{display:grid;grid-template-columns:1fr auto;padding-left:24px;align-items:center;white-space:nowrap}</style>
      <h2 class="inn">Når var formen best?</h2><p class="under inn" id="funn" style="--d:1;margin-top:8px;font-size:32px">Beste eFTP uke for uke. Høy søyle betyr nær egen årsbeste.</p>
      ${MND.map((m, i) => { const u = (Date.UTC(d.meta.aar, i, 1) - Date.UTC(d.meta.aar, 0, 1)) / 6048e5; return u < n - 1 ? `<span class="abs inn" style="--d:2;left:${320 + u * B}px;top:${TOPP - 36}px;font-size:26px">${m.length > 4 ? `${m.slice(0, 3)}.` : m}</span>` : ''; }).join('')}
      ${l.map((r, i) => `<div class="abs rad inn" style="--d:${2 + i * .15};top:${TOPP + i * H}px"><b class="tilpass" style="max-height:${H}px">${navn(r, d.meta.navn)}</b><div class="uker">${r.uker.map((v, u) => `<i${u === uke(r.dag, d.meta.aar) ? ' class="topp"' : ''} style="height:${v ? Math.max(6, (v - 50) * 2) : 0}%"></i>`).join('')}</div><div class="res" data-steg="1"><span>${kort(r.dag)}</span><b>${r.eftp} W</b></div></div>`).join('')}
      <p class="kred inn" style="--d:3">Beste 5, 10, 20 og 30 minutter med wattmåler, ute og inne. Bare de som har syklet Sa Calobra.</p>`;
  },
  start(c) {
    const { samme, ryttere } = c.d.sacalobra!;
    c.steg(1, () => { c.el.classList.add('avslort'); if (samme) c.q('#funn').textContent = `${TALL[samme.antall] ?? samme.antall} av ${(TALL[ryttere.length] ?? (ryttere.length === 14 ? 'fjorten' : String(ryttere.length))).toLowerCase()} hadde årets beste watt opp Sa Calobra ${dato(samme.dag)}.`; });
  },
}, {
  id: 'sacalobra', tema: 'natt', kanVises: d => !!d.sacalobra,
  html: ({ d }) => {
    const { vei, ryttere: L, bom } = d.sacalobra!, H = hoyde(L.length), V = vei.map(p => [180 + p[0], 372 + p[1]]), sti = V.map(p => p.join(' ')).join('L'), slaar = L.filter(r => r.tid < r.pers).length;
    const kolonne = (r: typeof L[number], mot: number | null) => { const f = forskjell(r.tid, mot); return `<span class="d${f.bedre ? ' bedre' : ''}">${f.t}</span>`; };
    return `<style>#s-sacalobra .li,#s-sacalobra .hode{left:860px;right:80px;display:grid;grid-template-columns:44px 1fr 132px 122px 122px;align-items:center}#s-sacalobra .li{height:${H}px;border-top:2px solid #ffffff2e;font:800 32px/1 "Barlow Condensed",sans-serif;opacity:0;transition:opacity .35s}#s-sacalobra .li.inne{opacity:1}#s-sacalobra .li>:nth-child(n+3),#s-sacalobra .hode>*{text-align:right;white-space:nowrap}#s-sacalobra .nr{color:var(--mel)}#s-sacalobra .d{font:500 27px/1 Barlow,sans-serif;color:#b9c4c2}#s-sacalobra .bedre{font-weight:600;color:#6fe39b}#s-sacalobra .hode{font-size:26px;color:var(--mel)}</style>
      <svg class="fyll" viewBox="0 0 1600 900"><g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M${sti}" stroke="#0b4a45" stroke-width="26"/><path d="M${sti}" stroke="${F.mint}" stroke-width="7"/></g>${L.map((r, i) => `<g class="r rull"><circle r="23" fill="${r.tid === L[0].tid ? F.s : F.p}" stroke="#fff" stroke-width="3"/><text y="8" text-anchor="middle" fill="#fff" font-family="Barlow Condensed" font-weight="800" font-size="23">${esc(r.navn.slice(0, 3))}</text></g>`).reverse().join('')}<g fill="#fff" font-weight="600" font-size="26"><text x="80" y="${V[0][1] - 38}">Sa Calobra</text><text x="${V.at(-1)![0] + 23}" y="${V.at(-1)![1] - 36}" text-anchor="end">Coll dels Reis</text></g></svg>
      <h2 class="inn">Hvem vinner Sa Calobra i toppform?</h2><p class="under inn" style="--d:1;margin-top:8px;font-size:32px;color:var(--mel)">Alle starter samtidig, hver med årets beste watt</p>
      <div class="abs stor" id="tid" style="left:80px;top:248px;font-size:130px">0:00</div>
      <div class="abs hode inn" style="--d:2;top:${TOPP - 40}px"><span></span><span></span><span></span><span>mot pers</span><span>mot ${d.meta.aar}</span></div>
      ${L.map((r, i) => `<div class="abs li" style="top:${TOPP + i * H}px"><span class="nr">${1 + L.findIndex(x => x.tid === r.tid)}</span><span class="tilpass" style="max-height:${H}px">${navn(r, d.meta.navn)}</span><span>${r.sikker ? '' : 'ca. '}${klokke(r.tid)}</span>${kolonne(r, r.pers)}${kolonne(r, r.iAar)}</div>`).join('')}
      <p class="kred inn" style="--d:3">${bom === null ? 'Tidene er anslag.' : `Tidene er anslag, typisk bom ${nf(bom / 60, 1)} min.`} ${slaar} av ${L.length} slår persen sin. Grønt er raskere.</p>`;
  },
  start(c) {
    const { vei, ryttere: L } = c.d.sacalobra!, prikker = c.qa<SVGGElement>('.r').reverse(), rader = c.qa('.li'), tid = c.q('#tid'), siste = L.at(-1)!.tid;
    const pos = (u: number) => {
      const m = u * 1e4; let a = 0, b = vei.length - 1; while (b - a > 1) { const h = a + b >> 1; if (vei[h][2] <= m) a = h; else b = h; }
      const p = vei[a], q = vei[b], k = Math.min(1, (m - p[2]) / (q[2] - p[2] || 1)); return [180 + p[0] + (q[0] - p[0]) * k, 372 + p[1] + (q[1] - p[1]) * k];
    };
    const tegn = (s: number) => { L.forEach((r, i) => { const [x, y] = pos(Math.min(1, s / r.tid)); prikker[i].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); rader[i].classList.toggle('inne', s >= r.tid); }); tid.textContent = klokke(s); };
    let ferdig = false; const slutt = () => { ferdig = true; tegn(siste); };
    c.steg(0, slutt); // Kommer man bakover til siden, er alle i mål.
    if (c.rolig) return slutt();
    tegn(0); c.loop(t => { if (ferdig) return; const k = Math.max(0, t - .8) / LOPSTID; if (k >= 1) slutt(); else tegn(k * siste); });
  },
}];
function kort(d: string) { const m = MND[+d.slice(5, 7) - 1]; return `${+d.slice(8)}. ${m.length > 4 ? `${m.slice(0, 3)}.` : m}`; }
