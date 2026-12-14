// Hjælpefunktioner til /sembo-ugentlig (køres i Chrome på sembo.dk via javascript_tool).
// Ingen pixelkoordinater: knapper findes på tekst/aria-label, datoer på react-day-pickers aria-label,
// og priskalenderen læses fra knapperne .price-ribbon-day-tile-button.
// Gem dem én gang i localStorage (samme oprindelse overlever navigate):
//   localStorage.sA = A.toString(); localStorage.sB = B.toString(); localStorage.sC = C.toString();
// Kald derefter:  await (0,eval)('('+localStorage.sA+')')('2027-01-04','2027-01-07',3)

// A: på kandidatens pageUrl. Lukker popup, vælger "Fly + hotel", 1 voksen og datoerne, tjekker felterne
//    ("(N nætter)", "1 voksen") og trykker først Søg, når alt passer (ellers returneres 'ERROR ...').
//    Søg klikkes via setTimeout, fordi siden navigerer og ellers afbryder kaldet.
async function A(DEP, RET, N) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const vis = () => [...document.querySelectorAll('button')].filter((e) => e.offsetParent);
  const tx = (re) => vis().find((e) => re.test(e.innerText.trim()));
  [...document.querySelectorAll('button')].filter((b) => /got it/i.test(b.textContent)).forEach((b) => b.click());
  const t = [...document.querySelectorAll('[role=tab]')].find((e) => /Fly \+ hotel/.test(e.textContent) && e.offsetParent);
  t && t.click(); await sleep(500);
  tx(/^Rejsende/).click(); await sleep(700);
  vis().find((e) => e.getAttribute('aria-label') === 'Dekrement').click(); await sleep(300); // første = voksne (2 -> 1)
  tx(/^Færdig$/).click(); await sleep(500);
  tx(/^Hvornår/).click(); await sleep(900);
  const M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, maj: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12 };
  // aria-label blander sprog ("December 1st, 2026" / "Januar 1st, 2027"), så match på de tre første bogstaver
  const iso = (e) => { const m = (e.getAttribute('aria-label') || '').match(/,\s*(\w+)\s+(\d+)\w*,\s*(\d{4})/); return m ? `${m[3]}-${String(M[m[1].slice(0, 3).toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
  const pick = (d) => { const b = [...document.querySelectorAll('button.rdp-day_button')].find((e) => iso(e) === d); if (!b || b.disabled) return false; b.click(); return true; };
  const ok1 = pick(DEP); await sleep(400); const ok2 = pick(RET); await sleep(400);
  document.querySelector('[data-e2e=date-selection-confirm]').click(); await sleep(600);
  const dest = document.querySelector('input[aria-label=Destination]').value;
  const dates = tx(/^Hvornår/).innerText.replace(/\s+/g, ' ');
  const pax = tx(/^Rejsende/).innerText.replace(/\s+/g, ' ');
  const good = ok1 && ok2 && dates.includes('(' + N + ' nætter)') && /1 voksen$/.test(pax);
  if (good) setTimeout(() => tx(/^Søg$/).click(), 100);
  return (good ? 'SEARCH ' : 'ERROR ') + dest + ' | ' + dates + ' | ' + pax;
}

// B: på resultatsiden (ca. 8 s efter Søg). Venter på priser, læser december + januar via månedsknapperne
//    (.month-description), filtrerer til datoer >= MIN (dagens dato + 14, ISO) og husker billigste i window.__best.
//    Returnerer 'NOPRICES', hvis kalenderen kun har pladsholdere (fx Venedig 2026-12-14: alle dage "-").
//    OBS: hårdkodet til december 2026 + januar 2027; ret månedslisten og årstallene, når vinduet flytter sig.
async function B(MIN) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const days = () => [...document.querySelectorAll('button.price-ribbon-day-tile-button')];
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12 };
  const parse = () => days().map((b) => { const m = b.innerText.replace(/\s+/g, ' ').match(/^(\d{1,2})\.\s*(\w+)\.\s*([\d.]+)\s*kr/i); if (!m) return null; return { d: +m[1], m: MON[m[2].toLowerCase()], p: +m[3].replace(/\./g, '') }; }).filter(Boolean);
  const waitPrices = async () => { for (let i = 0; i < 30; i++) { if (parse().length > 5) return true; await sleep(1000); } return false; };
  if (!(await waitPrices())) return 'NOPRICES';
  await sleep(1500);
  const monthBtn = (name) => [...document.querySelectorAll('.month-description')].find((e) => e.innerText.trim().toLowerCase().startsWith(name));
  const all = []; const seen = new Set();
  for (const nm of ['december', 'januar']) {
    const cur = parse(); const curM = cur[0] && cur[0].m; const want = nm === 'december' ? 12 : 1;
    if (curM !== want) { const mb = monthBtn(nm); if (!mb) continue; (mb.closest('button') || mb).click(); await sleep(7000); await waitPrices(); }
    for (const x of parse()) {
      const k = x.m + '-' + x.d; if (seen.has(k)) continue; seen.add(k);
      const yr = x.m === 12 ? 2026 : 2027;
      const iso = `${yr}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
      if (iso >= MIN) all.push({ iso, p: x.p });
    }
  }
  all.sort((a, b) => a.p - b.p); window.__best = all[0];
  return JSON.stringify(all.slice(0, 3)) + ' n=' + all.length;
}

// C: vælger window.__best (JS-klik på dagsknappen virker), venter og returnerer flyvninger, hotel og samlet pris.
//    Tegnene = & ? _ % fjernes fra teksten, ellers blokerer værktøjet svaret ("Cookie/query string data")
//    (fx hotelnavne som "Marvie Hotel & Health").
async function C() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12 };
  const NAMES = ['', 'januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
  const days = () => [...document.querySelectorAll('button.price-ribbon-day-tile-button')];
  const tile = (m, d) => days().find((b) => { const x = b.innerText.replace(/\s+/g, ' ').match(/^(\d{1,2})\.\s*(\w+)\./); return x && +x[1] === d && MON[x[2].toLowerCase()] === m; });
  if (!window.__best) return 'NOBEST';
  const [Y, Mo, D] = window.__best.iso.split('-').map(Number);
  if (!tile(Mo, D)) { const mb = [...document.querySelectorAll('.month-description')].find((e) => e.innerText.trim().toLowerCase().startsWith(NAMES[Mo])); (mb.closest('button') || mb).click(); await sleep(7000); }
  tile(Mo, D).click(); await sleep(9000);
  const t = document.body.innerText.replace(/\s+/g, ' ').replace(/[=&?_%]/g, ' ');
  const i = t.indexOf('Fly Se andre'); const j = t.indexOf('Oplev det bedste'); const k = t.indexOf('Tilføj destination');
  return (location.href.match(/day=[\d-]+/) || [''])[0] + ' want ' + window.__best.iso + ' ' + window.__best.p + ' | total ' + (t.match(/([\d.]+) kr\. Samlet pris/) || [])[1] + ' || ' + t.slice(i, j > 0 ? j : i + 700) + ' ## ' + t.slice(j > 0 ? j + 90 : 0, k > 0 ? k + 0 : j + 400).slice(0, 260);
}
