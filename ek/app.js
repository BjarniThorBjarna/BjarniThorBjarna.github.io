'use strict';
/* EK: verkja- og svefndagbók. Öll gögn eru í localStorage símans undir lyklinum ek.data. */

// ---------- Gögn ----------
const KEY = 'ek.data';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fresh = () => ({
  v: 1, entries: [], questions: [], earned: {}, sharedAt: null,
  meds: [['Íbúfen', '1 tafla'], ['Íbúfen', '2 töflur'], ['Parasetamól', '1 tafla'], ['Parasetamól', '2 töflur']]
    .map(([name, dose]) => ({ name, dose })),
  causes: ['Sjúkraþjálfun', 'Að lyfta börnum', 'Langur göngutúr'],
  settings: { help: true, badges: true, look: 'auto', theme: 'ber' }
});
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw), f = fresh();
    return { ...f, ...d, settings: { ...f.settings, ...d.settings } };
  } catch (e) {
    try { if (raw) localStorage.setItem('ek.skemmt', raw); } catch (_) {}
    return fresh();
  }
}
let db = load();
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('Ekki tókst að vista. Losaðu pláss í símanum og reyndu aftur.'); return false; }
}

// ---------- Dagsetningar ----------
const DAYS = ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'];
const DAYS_GEN = ['sunnudags', 'mánudags', 'þriðjudags', 'miðvikudags', 'fimmtudags', 'föstudags', 'laugardags'];
const MONTHS = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
const HOUR = 36e5;
const p2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const stamp = d => `${ymd(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const dayOf = at => at.slice(0, 10);
const timeOf = at => at.slice(11, 16);
const noon = day => new Date(day + 'T12:00');
const addDays = (day, n) => { const d = noon(day); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const cap = s => s[0].toUpperCase() + s.slice(1);
function longDay(day) {
  const d = noon(day), s = `${DAYS[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  if (day === today()) return `Í dag, ${s}`;
  if (day === addDays(today(), -1)) return `Í gær, ${s}`;
  return cap(s) + (day.slice(0, 4) !== today().slice(0, 4) ? ' ' + day.slice(0, 4) : '');
}
function ago(at) {
  const m = Math.max(0, Math.round((Date.now() - new Date(at)) / 6e4));
  if (m < 60) return `fyrir ${m} mín.`;
  if (m < 48 * 60) return `fyrir ${Math.floor(m / 60)} klst.`;
  const d = Math.floor(m / 1440);
  return `fyrir ${d} ${plural(d, 'degi', 'dögum')}`;
}
const plural = (n, one, many) => n % 10 === 1 && n % 100 !== 11 ? one : many;
const num = n => String(Math.round(n * 10) / 10).replace('.', ',');
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

// ---------- Hjálparföll fyrir skjáinn ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // aðeins fastar teikningar, aldrei texti frá notanda
    else if (k in el && k !== 'style' && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c);
  return el;
}
const svg = (body, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'),
  share: svg('<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v8h14v-8"/>'),
  ask: svg('<path d="M4 4h16v12H11l-5 4v-4H4z"/><path d="M10 8.6a2 2 0 113 1.7c-.7.4-1 .7-1 1.3M12 13.6v.01"/>'),
  gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  sleep: svg('<path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/>'),
  pain: svg('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
  meds: svg('<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-40 12 12)"/><path d="M9.4 8.9l5.2 6.2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>')
};
// ---------- Fígúrur ----------
const INK = 'fill="none" stroke="var(--on)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const petals = (n, r, c, R) => Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n; return `<circle cx="${(c + R * Math.sin(a)).toFixed(1)}" cy="${(c - R * Math.cos(a)).toFixed(1)}" r="${r}"/>`; }).join('');
const eyes = (y, d = 5.5) => `<path d="M${20 - d} ${y}v.01M${20 + d} ${y}v.01" stroke-width="4"/>`;
// Fimm fígúrur, frá polli upp í blóm.
const MOODS = [
  ['var(--bpain)', '<path d="M2 31c0-6 6-7 9-12s5-8 9-8 7 4 9 8 9 6 9 12c0 4-7 5-18 5S2 35 2 31z"/>', eyes(23.5) + '<path d="M16 31q4-4 8 0"/>'],
  ['color-mix(in oklab, var(--bpain), var(--bsleep))', '<path d="M4 26C4 15 10 8 20 8s16 8 16 18c0 7-5 10-16 10S4 33 4 26z"/>', eyes(21) + '<path d="M15.5 28.5q4.5-3 9 0"/>'],
  ['var(--bsleep)', '<circle cx="20" cy="20" r="16"/>', eyes(18) + '<path d="M15.5 26h9"/>'],
  ['color-mix(in oklab, var(--bsleep), var(--bmeds))', '<path d="M20 3c12 0 17 6 17 17s-5 17-17 17S3 31 3 20 8 3 20 3z"/>', eyes(17.5) + '<path d="M14 24q6 5.5 12 0"/>'],
  ['var(--bmeds)', petals(7, 7.6, 20, 11.2) + '<circle cx="20" cy="20" r="11"/>', '<path d="M12.5 18q2-3 4 0M23.5 18q2-3 4 0"/><path d="M14 23q6 7.5 12 0z" fill="var(--on)"/>']
];
const face = i => `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${MOODS[i][0]}">${MOODS[i][1]}</g><g ${INK}>${MOODS[i][2]}</g></svg>`;
const FACE = INK.replace('--on', '--face');
const BUDDY = {
  sleep: `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="var(--art)" d="M58 12a38 38 0 1030 56A33 33 0 0158 12z"/><g ${FACE} stroke-width="3.4"><path d="M27 54q5 5 10 0M47 60q5 5 10 0M36 70q4 3 8 1"/><path stroke="var(--on)" d="M70 22h11L70 35h11M88 42h7l-7 8h7"/></g></svg>`,
  pain: `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="var(--art)" d="M50 90C22 70 7 54 9 35 11 17 34 8 50 27 66 8 89 17 91 35c2 19-13 35-41 55z"/><g ${FACE} stroke-width="3.4"><path d="M32 47v.01M56 47v.01" stroke-width="7"/><path d="M37 61q7-5 14 0"/></g><g transform="rotate(-32 73 30)"><rect x="57" y="23" width="32" height="14" rx="7" fill="var(--bsleep)"/><path d="M69 27.5v.01M77 27.5v.01M69 32.5v.01M77 32.5v.01" ${INK} stroke-width="2.6"/></g></svg>`,
  meds: `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(24 50 50)"><rect x="27" y="7" width="46" height="86" rx="23" fill="var(--art)"/><path d="M27 48V30a23 23 0 0146 0v18z" fill="var(--bpain)"/><g ${FACE} stroke-width="3.4"><path d="M41 60v.01M59 60v.01" stroke-width="7"/><path d="M43 70q7 7 14 0"/></g></g></svg>`
};
const buddy = k => h('span', { class: 'buddy', html: BUDDY[k] });
const THEMES = { ber: ['Bleikt', '#F79BB9', '#FFD6E3', '#D3B5E5', '#5A2440'], haf: ['Haf', '#8FC3E8', '#D3E8F8', '#9FD9D0', '#1F3F5E'], sol: ['Ferskja', '#F8A98F', '#FFDCCF', '#F3CC79', '#5C2E2A'], lime: ['Lauf', '#B5D88C', '#E1F1CF', '#EFA9C8', '#2D4430'] };
const themePick = () => {
  const box = h('div', { class: 'themes', role: 'group', 'aria-label': 'Litir' });
  for (const [k, [name, a, b, c, ink]] of Object.entries(THEMES)) box.append(h('button', { type: 'button', 'aria-pressed': String(db.settings.theme === k), onclick: ev => {
    db.settings.theme = k; persist(); look(); [...box.children].forEach(x => x.setAttribute('aria-pressed', String(x === ev.currentTarget)));
  } }, h('span', { html: `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${b}">${petals(7, 7.6, 20, 11.2)}</g><circle cx="20" cy="20" r="11.5" fill="${a}"/><g fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"><path d="M15.5 18v.01M24.5 18v.01" stroke-width="3.6"/><path d="M16 22.5q4 4 8 0"/></g><circle cx="33" cy="7" r="5" fill="${c}"/></svg>` }), name));
  return box;
};
const FACE_TXT = ['Mjög illa', 'Illa', 'Sæmilega', 'Vel', 'Mjög vel'];
const FACE_LOW = ['mjög illa', 'illa', 'sæmilega', 'vel', 'mjög vel'];
const TITLE = { sleep: 'Svefn', pain: 'Verkir og líðan', meds: 'Lyf' };
const HELP = { yes: 'Já', some: 'Aðeins', no: 'Nei' };

let toastTimer;
function toast(msg, undo) {
  const t = document.getElementById('toast');
  t.replaceChildren(h('span', null, msg), undo ? h('button', { type: 'button', onclick: () => { t.className = ''; undo(); } }, 'Afturkalla') : '');
  t.className = 'on';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, undo ? 7000 : 3500);
}
const app = document.getElementById('app');
const go = path => { location.hash = '#/' + path; };
const back = () => history.back();
const iconBtn = (icon, label, onclick, disabled) => h('button', { type: 'button', class: 'icon', 'aria-label': label, onclick, disabled: !!disabled, html: ICON[icon] });
const bar = (title, kind) => h('header', { class: 'bar ' + (kind ? 'c-' + kind : 'plain') }, iconBtn('back', 'Til baka', back), h('h1', null, title), kind ? buddy(kind) : null);

// ---------- Útreikningar ----------
const sorted = () => [...db.entries].sort((a, b) => b.at.localeCompare(a.at) || b.made.localeCompare(a.made));
const medTxt = m => m.dose ? `${m.name}, ${m.dose}` : m.name;
const listTxt = a => a.length < 2 ? a.join('') : a.slice(0, -1).join('; ') + ' og ' + a[a.length - 1];
const pains = list => list.filter(e => e.pain != null).map(e => e.pain);
const isDay = e => e.type === 'pain' && (e.high != null || e.low != null || e.avg != null);
const summaryOf = day => db.entries.filter(e => isDay(e) && dayOf(e.at) === day).sort((a, b) => b.made.localeCompare(a.made))[0];
// Mest, minnst og meðaltal: það sem hún merkti sjálf gildir, annars reiknað úr skráningum dagsins.
function painOf(es) {
  const s = es.filter(isDay).sort((a, b) => b.made.localeCompare(a.made))[0] || {};
  let v = pains(es.filter(e => e.type === 'pain')), night = false;
  if (!v.length && !s.id) { v = pains(es); night = v.length > 0; }
  const high = s.high ?? (v.length ? Math.max(...v, s.low ?? 0, s.avg ?? 0) : null), low = s.low ?? (v.length ? Math.min(...v, s.high ?? 10, s.avg ?? 10) : null);
  let mean = s.avg ?? avg(v);
  if (s.avg == null && mean != null) mean = Math.min(high ?? 10, Math.max(low ?? 0, mean));
  return { high, low, avg: mean, night };
}
function byDay() {
  const m = new Map();
  for (const e of db.entries) { const d = dayOf(e.at); if (!m.has(d)) m.set(d, []); m.get(d).push(e); }
  return m;
}
function stats() {
  const m = byDay(), days = [...m.keys()].sort();
  let run = 0, best = 0, prev = null, filled = 0;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d;
    if (m.get(d).map(e => e.made).sort()[0].slice(0, 10) > d) filled++;
  }
  return { total: db.entries.length, days: days.length, filled, run: best };
}
const BADGES = [
  ...[1, 10, 25, 50, 100, 250, 500].map(n => ({ id: 't' + n, by: 'total', n, c: 'pain', txt: n === 1 ? 'Fyrsta skráningin' : `${n} skráningar` })),
  ...[7, 14, 30, 60, 100].map(n => ({ id: 'd' + n, by: 'days', n, c: 'sleep', txt: `${n} dagar skráðir` })),
  ...[1, 5, 15].map(n => ({ id: 'f' + n, by: 'filled', n, c: 'meds', txt: n === 1 ? 'Fyllti í eyðu' : `Fyllti í ${n} eyður` })),
  ...[3, 7, 14].map(n => ({ id: 'r' + n, by: 'run', n, c: 'sleep', txt: `${n} dagar í röð` }))
];
let newBadges = [];
function earn(quiet) {
  const s = stats();
  const got = BADGES.filter(b => !db.earned[b.id] && s[b.by] >= b.n);
  got.forEach(b => { db.earned[b.id] = today(); });
  if (!quiet && db.settings.badges) newBadges.push(...got);
}
const SHAPE = {
  total: petals(8, 11, 40, 23) + '<circle cx="40" cy="40" r="24"/>',
  days: '<path d="M22 62a15 15 0 01-2-30 21 21 0 0140-3 17 17 0 01-1 33z"/>',
  filled: '<path d="M40 69C19 54 9 43 10 29 12 15 30 9 40 23 50 9 68 15 70 29c1 14-9 25-30 40z"/>',
  run: '<path d="M40 8l9.5 19.5 21.5 3-15.5 15 3.7 21.5L40 57 20.8 67l3.7-21.5L9 30.5l21.5-3z"/>'
};
const medal = (b, on) => h('span', { html: `<svg class="medal c-${b.c}${on ? '' : ' off'}" viewBox="0 0 80 80" aria-hidden="true"><g class="rim">${SHAPE[b.by]}</g><g class="body">${SHAPE[b.by]}</g>${on ? '' : `<g fill="var(--sky)">${SHAPE[b.by]}</g>`}<text x="40" y="${{ total: 49, days: 54, filled: 47, run: 51 }[b.by]}">${b.n}</text></svg>` });

function store(entry, isNew) {
  const before = JSON.stringify(db);
  if (isNew) db.entries.push(entry);
  else db.entries = db.entries.map(e => e.id === entry.id ? entry : e);
  earn();
  if (persist()) return true;
  db = JSON.parse(before); newBadges = [];
  return false;
}
function remove(entry) {
  db.entries = db.entries.filter(e => e.id !== entry.id);
  persist();
  toast('Skráningu eytt', () => { db.entries.push(entry); persist(); render(); });
}

// ---------- Upphafsskjár ----------
let chartBack = 0, shown = 7;
function home() {
  const nav = (path, icon, label) => h('a', { href: '#/' + path }, h('span', { html: ICON[icon] }), label);
  const hill = t => h('a', { class: 'hill ' + t, href: '#/skra/' + t }, h('span', null, TITLE[t]), buddy(t));
  return [
    h('header', { class: 'top' }, h('h1', null, hello()),
      h('nav', { 'aria-label': 'Valmynd' }, nav('deila', 'share', 'Deila'), nav('spurningar', 'ask', 'Spurningar'), nav('stillingar', 'gear', 'Stillingar'))),
    badgeCard(), helpCard(),
    h('div', { class: 'hills', role: 'group', 'aria-label': 'Skrá' }, ['pain', 'sleep', 'meds'].map(hill)),
    h('section', null, dayPain(today(), 'Verkir í dag')),
    chart(), week(), logList(), badgeLine()
  ];
}
function hello() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Góða nótt' : hr < 18 ? 'Góðan daginn' : 'Gott kvöld';
}
function badgeCard() {
  if (!newBadges.length || !db.settings.badges) return null;
  const b = newBadges[newBadges.length - 1];
  return h('div', { class: 'ask badge' }, medal(b, true),
    h('div', null, h('h2', null, newBadges.length > 1 ? 'Ný merki!' : 'Nýtt merki!'), h('p', null, newBadges.map(x => x.txt).join(', '))),
    iconBtn('x', 'Loka', () => { newBadges = []; render(true); }));
}
function helpCard() {
  if (!db.settings.help) return null;
  const e = sorted().find(x => { const a = Date.now() - new Date(x.at); return x.type === 'meds' && !x.helped && a >= HOUR && a <= 24 * HOUR; });
  if (!e) return null;
  const set = v => { store({ ...e, helped: v }); render(true); if (v !== 'skip') toast('Vistað'); };
  return h('div', { class: 'ask' },
    h('h2', null, 'Hjálpaði þetta?'),
    h('p', null, `${listTxt(e.items.map(medTxt))}, kl. ${timeOf(e.at)}`),
    h('div', { class: 'answers' }, Object.entries(HELP).map(([k, v]) => h('button', { type: 'button', class: 'btn', onclick: () => set(k) }, v))),
    h('button', { type: 'button', class: 'link small', onclick: () => set('skip') }, 'Sleppa'));
}
function chart() {
  const end = addDays(today(), -14 * chartBack), m = byDay();
  const first = [...m.keys()].sort()[0] || today();
  const days = Array.from({ length: 14 }, (_, i) => addDays(end, i - 13));
  const a = noon(days[0]), b = noon(end);
  const range = a.getMonth() === b.getMonth() ? `${a.getDate()}.–${b.getDate()}. ${MONTHS[b.getMonth()]}`
    : `${a.getDate()}. ${MONTHS[a.getMonth()]} – ${b.getDate()}. ${MONTHS[b.getMonth()]}`;
  const cols = days.map(d => {
    const es = m.get(d) || [], pn = painOf(es), p = pn.avg ?? pn.high ?? pn.low, sl = es.filter(e => e.type === 'sleep');
    const hrs = sl.map(e => e.hours).filter(x => x != null), hr = hrs.length ? Math.max(...hrs) : null;
    const med = es.filter(e => e.type === 'meds').length;
    const gap = !es.length && d > first && d < today();
    const say = es.length ? [p != null && `verkir ${num(p)}` + (pn.high > pn.low ? `, mest ${pn.high}, minnst ${pn.low}` : ''), hr != null && `svefn ${num(hr)} klst.`, med && `lyf ${med} sinnum`].filter(Boolean).join(', ') || 'skráð' : 'ekkert skráð';
    return h('button', { type: 'button', class: `day${gap ? ' gap' : ''}${d === today() ? ' today' : ''}`, 'aria-label': `${longDay(d)}: ${say}`, onclick: () => go('dagur/' + d) },
      h('span', { class: 'plot' }, p != null && [h('span', { style: `margin-bottom:${Math.max(0, (pn.high ?? p) - p) * 8.2 * .064}rem` }, num(p)), h('i', { style: `height:${p * 8.2}%` }), pn.high > pn.low ? h('u', { style: `bottom:${pn.low * 8.2}%;height:${(pn.high - pn.low) * 8.2}%` }) : null]),
      h('span', { class: 'plot s' }, hr != null ? [num(hr), h('i', { style: `height:${Math.min(hr, 12) * 6.4}%` })] : sl.length ? h('i', { class: 'open' }) : null),
      h('span', { class: 'pill' }, med ? h('b') : null),
      h('span', { class: 'when' }, h('b', null, String(noon(d).getDate())), DAYS[noon(d).getDay()][0].toUpperCase()));
  });
  return h('section', null,
    h('div', { class: 'head' }, h('div', null, h('h2', null, 'Verkir og svefn'), h('p', { class: 'soft small' }, range)),
      h('div', { style: 'display:flex' },
        iconBtn('back', 'Fyrri tvær vikur', () => { chartBack++; render(true); }),
        iconBtn('next', 'Næstu tvær vikur', () => { chartBack--; render(true); }, !chartBack))),
    h('div', { class: 'chart' }, cols,
      h('span', { class: 'cap', style: 'top:0' }, 'Verkir að meðaltali, strikið sýnir minnst og mest'),
      h('span', { class: 'cap', style: 'top:7.8rem' }, 'Svefn í klukkustundum')),
    h('p', { class: 'soft small' }, 'Punktur: lyf skráð. Ýttu á dag til að sjá hann eða bæta við.'));
}
function week() {
  const sum = from => {
    const lo = addDays(today(), from - 6), hi = addDays(today(), from);
    const es = db.entries.filter(e => dayOf(e.at) >= lo && dayOf(e.at) <= hi);
    const w = es.filter(e => e.type === 'sleep' && e.wakes != null);
    const m = new Map(); es.forEach(e => m.set(dayOf(e.at), [...(m.get(dayOf(e.at)) || []), e]));
    return { n: es.length, pain: avg([...m.values()].map(x => painOf(x).avg).filter(x => x != null)), nights: w.length, bad: w.filter(e => e.wakes >= 3).length, meds: es.filter(e => e.type === 'meds').length };
  };
  const a = sum(0), b = sum(-7);
  if (!a.n) return null;
  const row = (label, val, prev) => h('div', null, h('dt', null, label), h('dd', null, val), b.n && prev != null ? h('dd', { class: 'prev' }, `Vikuna á undan: ${prev}`) : null);
  const nights = s => s.nights ? `${s.bad} af ${s.nights}` : null;
  return h('section', null, h('h2', null, 'Síðustu 7 dagar'),
    h('dl', { class: 'week' },
      row('Verkir að meðaltali', a.pain == null ? '–' : num(a.pain), b.pain == null ? null : num(b.pain)),
      row('Nætur þar sem þú vaknaðir þrisvar eða oftar', nights(a) || '–', nights(b)),
      row('Hversu oft lyf voru skráð', String(a.meds), String(b.meds))));
}
function dayPain(day, title) {
  const p = painOf(db.entries.filter(e => dayOf(e.at) === day)), s = summaryOf(day);
  const box = (label, v) => h('div', null, h('dt', null, label), h('dd', null, v == null ? '–' : num(v)));
  return h('div', null, h('h2', null, title),
    h('dl', { class: 'three' }, box('Mest', p.high), box('Minnst', p.low), box('Meðaltal', p.avg)),
    p.night ? h('p', { class: 'soft small', style: 'margin-bottom:.75rem' }, 'Þetta eru verkirnir um nóttina. Ekkert er skráð yfir daginn enn.') : null,
    h('a', { class: 'btn wide', href: s ? '#/breyta/' + s.id : `#/skra/pain/${day}/dagur` }, s ? 'Breyta' : 'Merkja mest, minnst og meðaltal'));
}
function describe(e) {
  const bits = [];
  if (isDay(e) && e.mood) bits.push(`Leið ${FACE_LOW[e.mood - 1]}`);
  if (e.type === 'meds') {
    if (HELP[e.helped]) bits.push('Hjálpaði: ' + HELP[e.helped].toLowerCase());
  }
  const pain = e.pain == null ? null : e.pain === 0 ? 'engir verkir' : `verkir ${e.pain}`;
  let title;
  if (e.type === 'meds') title = listTxt(e.items.map(medTxt));
  else if (e.type === 'sleep') {
    title = cap([e.quality && `svaf ${FACE_LOW[e.quality - 1]}`, e.hours != null && `${num(e.hours)} klst.`].filter(Boolean).join(', ') || 'svefn');
    if (e.wakes != null) bits.push(e.wakes ? `Vaknaði ${e.wakes} sinnum`.replace(/ 1 sinnum/, ' einu sinni').replace(/ 2 sinnum/, ' tvisvar').replace(/ 3 sinnum/, ' þrisvar') : 'Vaknaði ekki');
    if (pain) bits.push(cap(pain) + ' um nóttina');
  } else if (isDay(e)) title = 'Yfir daginn: ' + [e.high != null && `mest ${e.high}`, e.low != null && `minnst ${e.low}`, e.avg != null && `meðaltal ${e.avg}`].filter(Boolean).join(', ');
  else title = cap([pain, e.mood && `leið ${FACE_LOW[e.mood - 1]}`].filter(Boolean).join(', ') || 'athugasemd');
  if (e.same?.length) bits.push('Sama dag: ' + e.same.join(', '));
  if (e.before?.length) bits.push('Daginn áður: ' + e.before.join(', '));
  if (e.note) bits.push(e.note);
  return [title, bits.join('\n')];
}
const entryRow = e => { const [t, sub] = describe(e); return h('li', null, h('a', { class: 'entry c-' + e.type, href: '#/breyta/' + e.id }, h('span', { class: 'dot', html: ICON[e.type] }), h('div', null, h('strong', null, t), sub ? h('p', null, sub) : null), isDay(e) ? h('span') : h('time', null, timeOf(e.at)))); };
function logList() {
  const m = new Map();
  for (const e of sorted()) { const d = dayOf(e.at); if (!m.has(d)) m.set(d, []); m.get(d).push(e); }
  const days = [...m.keys()];
  return h('section', { class: 'log' }, h('h2', null, 'Skráningar'),
    days.length ? null : h('p', { class: 'soft', style: 'margin-top:.4rem' }, 'Hér birtast skráningarnar þínar. Byrjaðu á því sem hentar best núna.'),
    days.slice(0, shown).map(d => [h('h3', null, longDay(d)), h('ul', null, m.get(d).map(entryRow))]),
    days.length > shown ? h('button', { type: 'button', class: 'btn wide', style: 'margin-top:1rem', onclick: () => { shown += 14; render(true); } }, 'Sýna eldri') : null);
}
function badgeLine() {
  if (!db.settings.badges) return null;
  const n = BADGES.filter(b => db.earned[b.id]).length;
  return h('section', null, h('div', { class: 'head' }, h('div', null, h('h2', null, 'Merki'), h('p', { class: 'soft' }, n ? `${n} ${plural(n, 'merki komið', 'merki komin')}` : 'Fyrsta merkið kemur með fyrstu skráningu')),
    h('a', { class: 'btn', href: '#/merki' }, 'Skoða merki')));
}

// ---------- Skráningarform ----------
const choose = (cls, opts, get, set) => {
  const box = h('div', { class: cls, role: 'group' });
  const paint = () => [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(get() === opts[i].v)));
  opts.forEach(o => box.append(h('button', { type: 'button', class: o.cls, style: o.style, onclick: () => { set(get() === o.v ? null : o.v); paint(); } }, o.html ? h('span', { html: o.html }) : null, h('span', null, o.txt))));
  paint(); return box;
};
const field = (label, ...kids) => { const f = h('fieldset', null, h('legend', { class: 'q' }, label), ...kids); return f; };
const painField = (e, label, key = 'pain') => field(label,
  choose(key === 'pain' ? 'scale' : 'scale low', [...Array.from({ length: 10 }, (_, i) => ({ v: i + 1, txt: String(i + 1), style: `--p:${[22, 30, 38, 46, 54, 63, 72, 81, 90, 100][i]}%` })), { v: 0, txt: 'Engir verkir', cls: 'none' }], () => e[key], v => { e[key] = v; }),
  key !== 'pain' ? null : h('div', { class: 'ends' }, h('span', null, '1 er mjög vægt'), h('span', null, '10 er óbærilegt')));
const faceField = (e, key, label) => field(label, choose('faces', FACE_TXT.map((txt, i) => ({ v: i + 1, txt, html: face(i) })), () => e[key], v => { e[key] = v; }));
function stepField(e, key, label, o) {
  const out = h('output', { 'aria-live': 'polite' });
  const paint = () => { out.textContent = e[key] == null ? '–' : o.txt(e[key]); };
  const step = d => { e[key] = e[key] == null ? (d > 0 ? o.up : o.down) : Math.min(o.max, Math.max(0, e[key] + d * o.by)); paint(); };
  paint();
  return field(label, h('div', { class: 'step' },
    h('button', { type: 'button', 'aria-label': 'Minna', onclick: () => step(-1), html: ICON.minus }), out,
    h('button', { type: 'button', 'aria-label': 'Meira', onclick: () => step(1), html: ICON.plus })));
}
const clean = s => s.replace(/[+;]/g, ' ').replace(/\s+/g, ' ').trim();
function addCause(name) {
  const v = clean(name); if (!v) return null;
  const hit = db.causes.find(c => c.toLowerCase() === v.toLowerCase());
  if (!hit) { db.causes.push(v); persist(); }
  return hit || v;
}
function addMed(name, dose) {
  const n = clean(name).replace(/,/g, ' ').replace(/\s+/g, ' ').trim(), d = clean(dose); if (!n) return null;
  const known = db.meds.find(m => m.name.toLowerCase() === n.toLowerCase());
  const med = { name: known ? known.name : n, dose: d };
  if (!db.meds.some(m => m.name === med.name && m.dose.toLowerCase() === d.toLowerCase())) { db.meds.push(med); persist(); }
  return med;
}
function adder(fields, onAdd) {
  const ins = fields.map(f => h('input', { type: 'text', placeholder: f, 'aria-label': f, maxLength: 60, onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); run(); } } }));
  const run = () => { if (!ins[0].value.trim()) return ins[0].focus(); onAdd(...ins.map(i => i.value)); ins.forEach(i => { i.value = ''; }); };
  return h('div', { class: 'add' }, ins, h('button', { type: 'button', class: 'btn', onclick: run }, 'Bæta við'));
}
function causeField(e) {
  const box = h('div');
  const paint = () => {
    const names = [...new Set([...db.causes, ...e.same, ...e.before])];
    const grp = (key, label) => h('div', { class: 'group' }, h('span', { class: 'soft' }, label),
      h('div', { class: 'chips', role: 'group', 'aria-label': label }, names.map(n => h('button', { type: 'button', 'aria-pressed': String(e[key].includes(n)), onclick: ev => { e[key] = e[key].includes(n) ? e[key].filter(x => x !== n) : [...e[key], n]; ev.currentTarget.setAttribute('aria-pressed', String(e[key].includes(n))); } }, n))));
    box.replaceChildren(grp('same', 'Sama dag'), grp('before', 'Daginn áður'), adder(['Ný ástæða'], v => { addCause(v); paint(); }));
  };
  paint();
  return h('details', { open: !!(e.same.length || e.before.length) }, h('summary', null, 'Hvað gæti hafa gert verkina verri?'), box);
}
function noteField(e) {
  return h('label', null, h('span', { class: 'q' }, 'Athugasemd'), h('textarea', { rows: 3, value: e.note || '', oninput: ev => { e.note = ev.target.value; } }, e.note || ''));
}
function medField(e, quick) {
  const box = h('div');
  const paint = () => {
    const all = [...db.meds];
    e.items.forEach(i => { if (!all.some(m => m.name === i.name && m.dose === i.dose)) all.push(i); });
    const names = [...new Set(all.map(m => m.name))], log = sorted();
    const target = new Date(e.at).getTime() - 24 * HOUR;
    const y = quick && log.filter(x => x.type === 'meds' && Math.abs(new Date(x.at) - target) <= 3 * HOUR)
      .sort((p, q) => Math.abs(new Date(p.at) - target) - Math.abs(new Date(q.at) - target))[0];
    box.replaceChildren(
      y ? h('div', { style: 'margin-bottom:1.5rem' }, h('button', { type: 'button', class: 'btn wide', style: 'flex-direction:column;padding:.8rem 1rem', onclick: () => quick(y.items) },
        h('span', null, `Eins og ${dayOf(e.at) === today() ? 'í gær' : 'daginn áður'} kl. ${timeOf(y.at)}`),
        h('span', { style: 'font-weight:400' }, listTxt(y.items.map(medTxt))))) : '',
      h('h2', { class: 'q' }, 'Hvaða lyf tókstu?'),
      h('p', { class: 'soft', style: 'margin:-.4rem 0 .75rem' }, 'Veldu allt sem þú tókst á sama tíma.'),
      ...names.map(n => {
        const last = log.find(x => x.type === 'meds' && x.id !== e.id && x.items.some(i => i.name === n));
        return h('div', { class: 'med' },
          h('div', { class: 'head' }, h('strong', null, n), h('span', { class: 'soft small' }, last ? `Síðast skráð ${ago(last.at)}` : 'Ekki skráð áður')),
          h('div', { class: 'chips', role: 'group', 'aria-label': n }, all.filter(m => m.name === n).map(m => {
            const on = e.items.some(i => i.name === n && i.dose === m.dose);
            return h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { e.items = e.items.filter(i => i.name !== n); if (!on) e.items.push({ name: n, dose: m.dose }); paint(); } }, m.dose || n);
          })));
      }),
      h('details', null, h('summary', null, 'Bæta lyfi á listann'), adder(['Heiti', 'Skammtur'], (n, d) => { const m = addMed(n, d); if (m) { e.items = [...e.items.filter(i => i.name !== m.name), m]; paint(); } })));
  };
  paint(); box.repaint = paint;
  return box;
}
function form(type, day, old, whole) {
  if (type === 'pain' && old) whole = isDay(old);
  const now = new Date();
  const at = day && day !== today() ? `${day}T${type === 'sleep' ? '08:00' : '12:00'}` : stamp(now);
  const e = old ? JSON.parse(JSON.stringify(old)) : { id: uid(), type, at, made: stamp(now), note: '', ...(type === 'meds' ? { items: [], helped: null } : { pain: null, same: [], before: [] }) };
  const err = h('p', { class: 'err', role: 'alert' });
  const night = h('p', { class: 'soft', style: 'margin-top:.4rem' });
  const paintNight = () => { if (type === 'sleep' && e.at) { const d = noon(dayOf(e.at)); night.textContent = `Aðfaranótt ${DAYS_GEN[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`; } };
  let meds = null;
  const finish = undoable => {
    if (!e.at) { err.textContent = 'Veldu dag og tíma.'; return; }
    if (new Date(e.at) > Date.now() + 6e4) { err.textContent = 'Þessi tími er ekki kominn. Veldu fyrri tíma.'; return; }
    e.note = (e.note || '').trim();
    const some = type === 'meds' ? e.items.length : [e.pain, e.high, e.low, e.avg, e.mood, e.quality, e.hours, e.wakes].some(v => v != null) || e.note || e.same.length || e.before.length;
    if (!some) { err.textContent = type === 'meds' ? 'Veldu að minnsta kosti eitt lyf.' : 'Fylltu út að minnsta kosti eitt atriði.'; return; }
    if (whole) {
      if (e.high == null && e.low == null && e.avg == null) { err.textContent = 'Merktu mest, minnst eða meðaltal.'; return; }
      const [lo, me, hi] = [e.low, e.avg, e.high], over = (a, b) => a != null && b != null && a > b;
      if (over(lo, hi)) { err.textContent = 'Minnsti verkur getur ekki verið meiri en sá mesti.'; return; }
      if (over(lo, me) || over(me, hi)) { err.textContent = 'Meðaltalið þarf að vera á milli minnsta og mesta.'; return; }
    }
    if (!store(e, !old)) return;
    toast('Vistað', undoable ? () => { db.entries = db.entries.filter(x => x.id !== e.id); persist(); render(); } : null);
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    back();
  };
  const when = whole ? h('label', null, h('span', { class: 'q' }, 'Hvaða dag?'),
    h('input', { type: 'date', value: dayOf(e.at), max: today(), oninput: ev => { const v = ev.target.value; e.at = v ? `${v}T${v === today() ? timeOf(stamp(new Date())) : '12:00'}` : ''; } }))
    : h('label', null, h('span', { class: 'q' }, type === 'sleep' ? 'Hvenær vaknaðirðu?' : 'Hvenær?'),
    h('input', { type: 'datetime-local', value: e.at, max: stamp(now), oninput: ev => { e.at = ev.target.value; paintNight(); if (meds && e.at) meds.repaint(); } }), type === 'sleep' ? night : null);
  paintNight();
  let body;
  if (type === 'sleep') body = [
    faceField(e, 'quality', 'Hvernig svafstu?'),
    stepField(e, 'hours', 'Hvað svafstu lengi?', { by: .5, max: 24, up: 7, down: 6.5, txt: v => num(v) + ' klst.' }),
    stepField(e, 'wakes', 'Hvað vaknaðirðu oft?', { by: 1, max: 30, up: 1, down: 0, txt: v => v === 0 ? 'Aldrei' : v === 1 ? 'Einu sinni' : v === 2 ? 'Tvisvar' : v === 3 ? 'Þrisvar' : v + ' sinnum' }),
    painField(e, 'Verkir um nóttina'), causeField(e), noteField(e), when];
  else if (type === 'pain' && whole) body = [painField(e, 'Hvað var verkurinn mestur?', 'high'), painField(e, 'Hvað var hann minnstur?', 'low'), painField(e, 'Hvað var hann að meðaltali?', 'avg'),
    faceField(e, 'mood', 'Hvernig leið þér yfir daginn?'), causeField(e), noteField(e), when];
  else if (type === 'pain') body = [painField(e, 'Hversu miklir eru verkirnir?'), faceField(e, 'mood', 'Hvernig líður þér?'), causeField(e), noteField(e), when];
  else {
    meds = medField(e, old ? null : items => { e.items = JSON.parse(JSON.stringify(items)); finish(true); });
    body = [meds, old ? field('Hjálpaði þetta?', choose('chips', Object.entries(HELP).map(([v, txt]) => ({ v, txt })), () => e.helped, v => { e.helped = v; })) : null, noteField(e), when];
  }
  // Þegar fyllt er í liðinn dag sést dagurinn efst.
  const past = !old && day && day !== today();
  return [bar(TITLE[type], type), h('div', { class: 'page', onclick: () => { err.textContent = ''; } }, past ? h('p', { class: 'soft' }, longDay(day)) : null,
    type === 'pain' && !old ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Hvað viltu skrá?' }, [[false, past ? 'Á ákveðnum tíma' : 'Núna'], [true, 'Yfir daginn']].map(([w, txt]) =>
      h('button', { type: 'button', 'aria-pressed': String(!!whole === w), onclick: () => {
        const dd = day || today(), s = w && summaryOf(dd);
        location.replace(s ? '#/breyta/' + s.id : `#/skra/pain/${dd}${w ? '/dagur' : ''}`);
      } }, txt))) : null, body, err),
    h('div', { class: 'save' }, old ? h('button', { type: 'button', class: 'btn danger', onclick: () => { remove(old); back(); } }, 'Eyða') : null,
      h('button', { type: 'button', class: 'btn fill', onclick: () => { finish(false); if (err.textContent) err.scrollIntoView({ block: 'center' }); } }, 'Vista'))];
}

// ---------- Aðrar síður ----------
function dayPage(day) {
  const es = sorted().filter(e => dayOf(e.at) === day);
  return [bar(longDay(day)), h('div', { class: 'page log' },
    day <= today() ? dayPain(day, 'Verkir yfir daginn') : null,
    es.length ? h('ul', null, es.map(entryRow)) : h('p', { class: 'soft' }, 'Ekkert skráð þennan dag. Skráðu það sem þú manst.'),
    day <= today() ? h('div', { class: 'stack' }, h('h2', null, 'Bæta við'), ['sleep', 'pain', 'meds'].map(t => h('a', { class: 'btn wide', href: `#/skra/${t}/${day}` }, TITLE[t]))) : null)];
}
function questions() {
  const list = [...db.questions].sort((a, b) => a.done - b.done);
  return [bar('Spurningar til læknis'), h('div', { class: 'page' },
    h('div', null, h('p', { class: 'soft' }, 'Skrifaðu spurningar þegar þær koma upp. Þær fylgja með þegar þú deilir dagbókinni.'),
      adder2(v => { db.questions.push({ id: uid(), text: v, done: false, made: stamp(new Date()) }); persist(); render(true); })),
    list.length ? h('ul', { class: 'rows' }, list.map(q => h('li', null,
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: q.done, onchange: ev => { q.done = ev.target.checked; persist(); render(true); } }), h('span', { class: q.done ? 'done' : null }, q.text)),
      iconBtn('x', 'Eyða spurningu', () => { const old = db.questions; db.questions = db.questions.filter(x => x.id !== q.id); persist(); render(true); toast('Spurningu eytt', () => { db.questions = old; persist(); render(true); }); })))) : null)];
}
function adder2(onAdd) {
  const t = h('textarea', { rows: 2, placeholder: 'Ný spurning', 'aria-label': 'Ný spurning' });
  return h('div', { class: 'stack', style: 'margin-top:1rem' }, t, h('button', { type: 'button', class: 'btn', onclick: () => { const v = t.value.trim(); if (v) onAdd(v); else t.focus(); } }, 'Bæta við spurningu'));
}
function settings() {
  const sw = (key, label) => h('label', { class: 'switch' }, h('span', null, label), h('input', { type: 'checkbox', checked: db.settings[key], onchange: ev => { db.settings[key] = ev.target.checked; if (key === 'badges') newBadges = []; persist(); } }));
  const rm = (key, i, label) => iconBtn('x', `Taka ${label} af listanum`, () => { const old = db[key]; db[key] = old.filter((_, j) => j !== i); persist(); render(true); toast('Tekið af listanum', () => { db[key] = old; persist(); render(true); }); });
  const file = h('input', { type: 'file', accept: '.csv,text/csv,text/comma-separated-values,text/plain,application/vnd.ms-excel', hidden: true, onchange: ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) readFile(f); } });
  const result = h('div', { role: 'status', id: 'import' });
  return [bar('Stillingar'), h('div', { class: 'page' },
    h('div', null, h('h2', { class: 'q' }, 'Lyfin mín'), h('ul', { class: 'rows' }, db.meds.map((m, i) => h('li', null, h('span', null, medTxt(m)), rm('meds', i, medTxt(m))))),
      adder(['Heiti', 'Skammtur'], (n, d) => { addMed(n, d); render(true); })),
    h('div', null, h('h2', { class: 'q' }, 'Það sem gæti gert verkina verri'), h('ul', { class: 'rows' }, db.causes.map((c, i) => h('li', null, h('span', null, c), rm('causes', i, c)))),
      adder(['Ný ástæða'], v => { addCause(v); render(true); })),
    h('div', null, sw('help', 'Spyrja hvort lyfin hjálpuðu'), sw('badges', 'Merki fyrir skráningar')),
    field('Litir', themePick()),
    field('Ljóst eða dökkt', choose('chips', [{ v: 'auto', txt: 'Dökkt á kvöldin og nóttunni' }, { v: 'light', txt: 'Alltaf ljóst' }, { v: 'dark', txt: 'Alltaf dökkt' }], () => db.settings.look, v => { db.settings.look = v || db.settings.look; persist(); look(); })),
    h('div', { class: 'stack' }, h('h2', null, 'Sækja gögn úr skrá'), h('p', { class: 'soft' }, 'Notaðu skrá sem þú hefur deilt áður, til dæmis í nýjum síma. Það sem er þegar í símanum helst óbreytt.'),
      file, h('button', { type: 'button', class: 'btn', onclick: () => file.click() }, 'Velja skrá'), result))];
}
function badges() {
  const s = stats();
  const todo = BADGES.filter(b => !db.earned[b.id]);
  // Aðeins næsta merki í hverjum flokki, svo listinn virki ekki eins og verkefnalisti.
  const next = Object.values(todo.reduce((o, b) => { o[b.by] = o[b.by] || b; return o; }, {}));
  const got = BADGES.filter(b => db.earned[b.id]);
  return [bar('Merki'), h('div', { class: 'page' },
    got.length ? h('ul', { class: 'medals' }, got.map(b => h('li', null, medal(b, true), b.txt))) : h('p', { class: 'soft' }, 'Engin merki enn. Fyrsta merkið kemur með fyrstu skráningu.'),
    next.length ? h('div', { class: 'stack' }, h('h2', null, 'Næstu merki'), h('ul', { class: 'medals' }, next.map(b => h('li', null, medal(b, false), h('span', null, b.txt), h('span', { class: 'soft small' }, `${Math.min(s[b.by], b.n)} af ${b.n}`))))) : null,
    h('p', { class: 'soft' }, 'Merki sem þú hefur fengið hverfa aldrei, þótt dagar falli úr.'))];
}

// ---------- CSV ----------
const COLS = ['Tegund', 'Dagsetning', 'Tími', 'Verkir (0-10)', 'Mestir verkir', 'Minnstir verkir', 'Meðalverkur', 'Líðan (1-5)', 'Svefngæði (1-5)', 'Svefn (klst.)', 'Vaknaði oft', 'Lyf', 'Hjálpaði', 'Ástæður sama dag', 'Ástæður daginn áður', 'Texti', 'Svarað', 'Skráð', 'Auðkenni'];
const T_Q = 'Spurning til læknis', T_M = 'Lyfjalisti', T_C = 'Ástæðulisti';
const cell = v => {
  let s = v == null ? '' : String(v);
  if (/^'*[=+\-@]/.test(s)) s = "'" + s; // svo Excel túlki texta ekki sem formúlu
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
function toCSV() {
  const rows = [COLS];
  for (const e of sorted().reverse()) rows.push([TITLE[e.type], dayOf(e.at), timeOf(e.at), e.pain, e.high, e.low, e.avg, e.mood, e.quality, e.hours == null ? '' : num(e.hours), e.wakes,
    (e.items || []).map(medTxt).join(' + '), HELP[e.helped] || (e.helped === 'skip' ? 'Sleppt' : ''), (e.same || []).join(' + '), (e.before || []).join(' + '), e.note, '', e.made.replace('T', ' '), e.id]);
  const extra = (t, text, o = {}) => { const r = Array(COLS.length).fill(''); r[0] = t; r[COLS.indexOf('Texti')] = text; Object.entries(o).forEach(([k, v]) => { r[COLS.indexOf(k)] = v; }); rows.push(r); };
  db.questions.forEach(q => extra(T_Q, q.text, { Dagsetning: dayOf(q.made), Tími: timeOf(q.made), Svarað: q.done ? 'Já' : 'Nei', Skráð: q.made.replace('T', ' '), Auðkenni: q.id }));
  db.meds.forEach(m => extra(T_M, '', { Lyf: medTxt(m) }));
  db.causes.forEach(c => extra(T_C, '', { 'Ástæður sama dag': c }));
  return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
function parseCSV(text) {
  text = text.replace(/^\ufeff/, '');
  const head = text.split(/\r?\n/, 1)[0];
  const sep = [';', ',', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(s => s.replace(/^'(?='*[=+\-@])/, '')));
}
function fromCSV(text) {
  const rows = parseCSV(text), head = rows.shift() || [], at = Object.fromEntries(COLS.map(c => [c, head.indexOf(c)]));
  if (at.Tegund < 0 || at.Dagsetning < 0 || at.Auðkenni < 0) return null;
  const out = { entries: [], questions: [], meds: [], causes: [], bad: 0 };
  const day = s => { let m = /^(\d{4})-(\d\d?)-(\d\d?)/.exec(s); if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`; m = /^(\d\d?)\.(\d\d?)\.(\d{4})/.exec(s); return m ? `${m[3]}-${p2(m[2])}-${p2(m[1])}` : null; };
  const time = s => { const m = /(\d\d?):(\d\d)/.exec(s); return m ? `${p2(m[1])}:${m[2]}` : null; };
  const n = (s, lo, hi) => { const v = parseFloat(String(s).replace(',', '.')); return s === '' || !(v >= lo && v <= hi) ? null : v; };
  const split = s => s.split(' + ').map(x => x.trim()).filter(Boolean);
  const med = s => { const i = s.indexOf(', '); return i < 0 ? { name: s, dose: '' } : { name: s.slice(0, i), dose: s.slice(i + 2) }; };
  for (const r of rows) {
    const g = c => (r[at[c]] || '').trim(), t = g('Tegund');
    if (!t) continue;
    if (t === T_M) { if (g('Lyf')) out.meds.push(med(g('Lyf'))); continue; }
    if (t === T_C) { if (g('Ástæður sama dag')) out.causes.push(g('Ástæður sama dag')); continue; }
    const d = day(g('Dagsetning')), tm = time(g('Tími')) || '12:00';
    if (!d || isNaN(new Date(`${d}T${tm}`))) { out.bad++; continue; }
    const md = day(g('Skráð')), made = md ? `${md}T${time(g('Skráð')) || '12:00'}` : `${d}T${tm}`;
    const id = g('Auðkenni') || uid();
    if (t === T_Q) { out.questions.push({ id, text: g('Texti'), done: g('Svarað') === 'Já', made }); continue; }
    const type = Object.keys(TITLE).find(k => TITLE[k] === t);
    if (!type) { out.bad++; continue; }
    const e = { id, type, at: `${d}T${tm}`, made, note: g('Texti') };
    if (type === 'meds') {
      e.items = split(g('Lyf')).map(med); const w = g('Hjálpaði');
      e.helped = Object.keys(HELP).find(k => HELP[k] === w) || (w === 'Sleppt' ? 'skip' : null);
      if (!e.items.length) { out.bad++; continue; }
    } else {
      e.pain = n(g('Verkir (0-10)'), 0, 10); e.same = split(g('Ástæður sama dag')); e.before = split(g('Ástæður daginn áður'));
      if (type === 'pain') { e.high = n(g('Mestir verkir'), 0, 10); e.low = n(g('Minnstir verkir'), 0, 10); e.avg = n(g('Meðalverkur'), 0, 10); }
      if (type === 'pain') e.mood = n(g('Líðan (1-5)'), 1, 5);
      else { e.quality = n(g('Svefngæði (1-5)'), 1, 5); e.hours = n(g('Svefn (klst.)'), 0, 24); e.wakes = n(g('Vaknaði oft'), 0, 99); }
    }
    out.entries.push(e);
  }
  return out;
}
async function readFile(f) {
  const box = document.getElementById('import');
  let d = null;
  try { d = fromCSV(await f.text()); } catch (e) {}
  if (!d) { box.replaceChildren(h('p', { class: 'err' }, 'Þetta er ekki skrá úr EK. Veldu CSV-skrá sem þú hefur deilt úr appinu.')); return; }
  const have = new Set([...db.entries, ...db.questions].map(e => e.id));
  const es = d.entries.filter(e => !have.has(e.id)), qs = d.questions.filter(q => !have.has(q.id));
  const bad = d.bad ? ` ${d.bad} ${plural(d.bad, 'línu', 'línum')} í skránni var ekki hægt að lesa úr.` : '';
  const run = () => {
    const before = JSON.stringify(db), first = !db.entries.length;
    db.entries.push(...es); db.questions.push(...qs);
    if (first) { if (d.meds.length) db.meds = []; if (d.causes.length) db.causes = []; }
    d.meds.forEach(m => { if (!db.meds.some(x => x.name === m.name && x.dose === m.dose)) db.meds.push(m); });
    d.causes.forEach(c => { if (!db.causes.includes(c)) db.causes.push(c); });
    earn(true);
    if (!persist()) { db = JSON.parse(before); return; }
    toast('Gögnin eru komin í símann'); back();
  };
  box.replaceChildren(h('div', { class: 'stack' },
    h('p', null, `Í skránni: ${d.entries.length} ${plural(d.entries.length, 'skráning', 'skráningar')}, þar af ${es.length} ${plural(es.length, 'ný', 'nýjar')}.${bad}`),
    h('button', { type: 'button', class: 'btn fill', onclick: run }, 'Setja í símann')));
}
function share() {
  const name = `EK-dagbok-${today()}.csv`;
  const mark = () => { db.sharedAt = today(); persist(); };
  const save = () => {
    const url = URL.createObjectURL(new Blob([toCSV()], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3e4); mark(); render(true); toast('Skráin er vistuð í niðurhali');
  };
  const send = async () => {
    const f = new File([toCSV()], name, { type: 'text/csv' });
    if (!navigator.canShare?.({ files: [f] })) return save();
    try { await navigator.share({ files: [f], title: 'EK dagbók' }); mark(); render(true); }
    catch (e) { if (e.name !== 'AbortError') save(); }
  };
  const n = db.entries.length;
  return [bar('Deila dagbókinni'), h('div', { class: 'page' },
    h('p', null, n ? `Öll dagbókin, ${n} ${plural(n, 'skráning', 'skráningar')}, fer í eina skrá sem opnast í Excel. Þú velur svo hvert hún fer, til dæmis í tölvupósti eða Messenger.` : 'Dagbókin er tóm. Skráðu eitthvað fyrst, þá geturðu deilt henni.'),
    h('div', { class: 'stack' }, h('button', { type: 'button', class: 'btn fill wide', disabled: !n, onclick: send }, 'Deila'), h('button', { type: 'button', class: 'btn wide', disabled: !n, onclick: save }, 'Vista skrána í símann')),
    h('p', { class: 'soft' }, 'Dagbókin er aðeins geymd í þessum síma. Skráin er líka öryggisafrit, svo það er gott að deila henni öðru hverju.' + (db.sharedAt ? ` Síðast gert: ${longDay(db.sharedAt).toLowerCase()}.` : '')))];
}

// ---------- Leiðir og ræsing ----------
function look() {
  const hr = new Date().getHours(), s = db.settings.look;
  const night = s === 'dark' || (s === 'auto' && (hr >= 20 || hr < 8));
  document.documentElement.toggleAttribute('data-night', night);
  document.documentElement.dataset.theme = db.settings.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim();
}
let homeY = 0, wasHome = true;
function render(stay) {
  const [r = '', a, b, c] = location.hash.replace(/^#\/?/, '').split('/');
  const y = scrollY, okDay = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(noon(d));
  let v = null;
  if (r === 'skra' && TITLE[a]) v = form(a, okDay(b) ? b : null, null, a === 'pain' && c === 'dagur');
  else if (r === 'breyta') { const e = db.entries.find(x => x.id === a); if (e) v = form(e.type, null, e); }
  else if (r === 'dagur' && okDay(a)) v = dayPage(a);
  else if (r === 'spurningar') v = questions();
  else if (r === 'stillingar') v = settings();
  else if (r === 'deila') v = share();
  else if (r === 'merki') v = badges();
  const isHome = !v;
  if (r === 'skra' || r === 'breyta') document.getElementById('toast').className = '';
  app.replaceChildren(...(v || home()).flat(3).filter(Boolean));
  if (stay === true) scrollTo(0, y);
  else { scrollTo(0, isHome && !wasHome && !newBadges.length ? homeY : 0); app.focus({ preventScroll: true }); }
  wasHome = isHome;
}
addEventListener('scroll', () => { if (wasHome) homeY = scrollY; }, { passive: true });
addEventListener('hashchange', () => render());
addEventListener('storage', e => { if (e.key === KEY) { db = load(); if (wasHome) render(true); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { look(); if (wasHome) render(true); } });
setInterval(look, 6e4);

look();
// Flýtileið af tákni appsins: upphafsskjárinn er settur undir svo „til baka“ virki.
const jump = new URLSearchParams(location.search).get('log');
if (location.search || location.hash.length > 2) history.replaceState(null, '', location.pathname + '#/');
render();
if (TITLE[jump]) go('skra/' + jump);
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  // Ný útgáfa komin: endurhlaða strax ef ekki er verið að skrá.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (wasHome) location.reload(); }, { once: true });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
