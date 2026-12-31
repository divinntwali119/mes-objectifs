'use strict';
/* Mes objectifs — application hors ligne, données stockées sur l'appareil */

const KEY = 'mes-objectifs-v1';
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- dates ---------- */
const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => fmt(new Date());
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
const mondayOf = ds => { const d = parse(ds); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return fmt(d); };
const periodKey = (freq, ds) => freq === 'day' ? ds : freq === 'week' ? mondayOf(ds) : ds.slice(0, 7);
const PERIOD_DAYS = { day: 1, week: 7, month: 30.4375 };
const PERIOD_LABEL = { day: "aujourd'hui", week: 'cette semaine', month: 'ce mois-ci' };
const FREQ_NAME = { day: 'par jour', week: 'par semaine', month: 'par mois' };
function dateFR(ds) {
  const d = parse(ds);
  const opts = { day: 'numeric', month: 'long' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('fr-FR', opts);
}
const num = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR');

/* ---------- icônes (trait fin, sans cadre) ---------- */
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r=".8"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  archive: '<path d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'
};
const ic = (n, s = 22) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

/* ---------- données ---------- */
const COLORS = ['#e4572e', '#f2a541', '#76b041', '#2e86ab', '#8e6bbf', '#d6477e', '#4aa39a', '#9a9a9a'];
function defaults() {
  return {
    v: 1, name: 'Divin', theme: 'auto',
    reminder: { on: false, time: '20:00', last: '' },
    categories: [
      { id: 'c1', name: 'Santé', color: COLORS[2] },
      { id: 'c2', name: 'Argent', color: COLORS[1] },
      { id: 'c3', name: 'Apprentissage', color: COLORS[3] },
      { id: 'c4', name: 'Projets', color: COLORS[4] },
      { id: 'c5', name: 'Personnel', color: COLORS[5] }
    ],
    questions: ["Qu'est-ce qui a avancé cette semaine ?", "Qu'est-ce qui a bloqué ?", "Qu'est-ce que j'ajuste la semaine prochaine ?"],
    goals: [], tasks: [], reviews: {}
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v) { if (!s.name && !s.nameSet) s.name = 'Divin'; return { ...defaults(), ...s, reminder: { ...defaults().reminder, ...(s.reminder || {}) } }; }
  } catch (e) { /* données illisibles : on repart de zéro */ }
  return defaults();
}
let S = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const ui = { tab: 'today', filter: 'active', sort: 'manual', catf: 'all', reorder: false };
const cat = id => S.categories.find(c => c.id === id);
const goal = id => S.goals.find(g => g.id === id);
const task = id => S.tasks.find(t => t.id === id);

/* ---------- calculs de progression ---------- */
function stats(g, now = todayStr()) {
  let done = 0, total = 1;
  if (g.type === 'number') { done = g.log.reduce((a, l) => a + l.v, 0); total = g.target || 1; }
  else if (g.type === 'habit') {
    done = g.log.length;
    const days = Math.max(1, daysBetween(g.start, g.end) + 1);
    total = Math.max(1, Math.round(g.times * days / PERIOD_DAYS[g.freq]));
  } else if (g.type === 'steps') { total = g.steps.length || 1; done = g.steps.filter(s => s.done).length; }
  else { done = g.done ? 1 : 0; }
  const pct = Math.min(1, done / total);
  const span = Math.max(1, daysBetween(g.start, g.end) + 1);
  const elapsed = Math.min(span, Math.max(0, daysBetween(g.start, now) + 1));
  const exp = elapsed / span;
  return { done, total, pct, exp, gap: (pct - exp) * total, complete: pct >= 1, daysLeft: Math.max(0, daysBetween(now, g.end)), started: daysBetween(g.start, now) >= 0 };
}
const unitOf = g => g.type === 'number' ? (g.unit || '') : g.type === 'habit' ? 'fois' : g.type === 'steps' ? 'étapes' : '';
function paceText(g, s) {
  if (s.complete) return 'Atteint';
  if (!s.started) return `Commence le ${dateFR(g.start)}`;
  if (g.type === 'check') return `À faire avant le ${dateFR(g.end)}`;
  if (daysBetween(todayStr(), g.end) < 0) return 'Échéance passée';
  if (s.gap >= -s.total * 0.02) return s.gap > s.total * 0.05 ? 'En avance' : 'Dans le rythme';
  return `En retard de ${num(Math.ceil(-s.gap))} ${unitOf(g)}`.trim();
}
function deadlineText(g, s) {
  const d = daysBetween(todayStr(), g.end);
  if (s.complete) return 'Terminé';
  if (d < 0) return `Échéance dépassée (${dateFR(g.end)})`;
  if (d === 0) return "Échéance aujourd'hui";
  return `Échéance ${dateFR(g.end)} · ${d} jour${d > 1 ? 's' : ''} restant${d > 1 ? 's' : ''}`;
}
function habitPeriodCount(g) {
  const k = periodKey(g.freq, todayStr());
  return g.log.filter(l => periodKey(g.freq, l.d) === k).length;
}
const isActive = g => g.status === 'active';
const isComplete = g => stats(g).complete;
function pendingCount() {
  return S.goals.filter(g => isActive(g) && !isComplete(g) && stats(g).started).filter(g => {
    if (g.type === 'habit') return habitPeriodCount(g) < g.times;
    return stats(g).gap < -stats(g).total * 0.02;
  }).length;
}

/* ---------- actions sur les objectifs ---------- */
function mutate(g, fn) {
  const before = stats(g).complete;
  fn(g);
  save();
  if (!before && stats(g).complete) toast(`Objectif atteint : ${g.title}${g.reward ? '. Ta récompense : ' + g.reward : ''}`, 5000);
}
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ---------- affichage ---------- */
function card(g, mode) {
  const s = stats(g), c = cat(g.cat);
  let extra = '';
  if (mode === 'today') extra = quick(g, s);
  const mv = mode === 'list' && ui.reorder && ui.sort === 'manual' ? `
    <div style="display:flex"><button class="ibtn" data-action="up" data-id="${g.id}" aria-label="Monter">${ic('up', 18)}</button>
    <button class="ibtn" data-action="down" data-id="${g.id}" aria-label="Descendre">${ic('down', 18)}</button></div>` : '';
  const detail = g.type === 'number' ? `${num(s.done)} / ${num(s.total)} ${esc(g.unit)}` :
    g.type === 'habit' ? `${s.done} / ${s.total} fois` :
    g.type === 'steps' ? `${s.done} / ${g.steps.length} étapes` : (g.done ? 'Accompli' : 'Pas encore fait');
  return `<article class="card ${s.complete ? 'done' : ''}">
    <div class="card-h">
      <button class="card-main" data-action="open" data-id="${g.id}">
        <div class="card-title">${esc(g.title)}</div>
        <div class="meta">${c ? `<span class="dot" style="background:${c.color}"></span>${esc(c.name)} · ` : ''}${esc(detail)}</div>
        ${mode === 'list' ? `<div class="meta">${deadlineText(g, s)}</div>` : ''}
      </button>${mv}
    </div>
    <div class="bar" role="progressbar" aria-valuenow="${Math.round(s.pct * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${s.pct * 100}%"></i></div>
    <div class="pace"><span>${paceText(g, s)}</span><span>${Math.round(s.pct * 100)} %</span></div>
    ${extra}
  </article>`;
}
function quick(g, s) {
  if (!isActive(g) || s.complete || !s.started) return '';
  if (g.type === 'number') {
    const weeks = Math.max(1, s.daysLeft / 7);
    const need = Math.max(0, s.total - s.done) / weeks;
    return `<form class="inline" data-form="add-value" data-id="${g.id}">
      <input type="number" step="any" inputmode="decimal" name="v" placeholder="Ajouter ${esc(g.unit)}" aria-label="Valeur à ajouter" required>
      <button class="btn primary">Ajouter</button></form>
      <p class="hint">Pour tenir le rythme : environ ${num(need)} ${esc(g.unit)} par semaine.</p>`;
  }
  if (g.type === 'habit') {
    const n = habitPeriodCount(g), todayN = g.log.filter(l => l.d === todayStr()).length;
    return `<p class="hint">${n} / ${g.times} ${PERIOD_LABEL[g.freq]}</p>
      <div class="actions"><button class="btn primary" data-action="habit-add" data-id="${g.id}">${ic('check', 18)} Fait</button>
      ${todayN ? `<button class="btn" data-action="habit-undo" data-id="${g.id}">${ic('undo', 18)} Annuler</button>` : ''}</div>`;
  }
  if (g.type === 'steps') {
    const next = g.steps.map((st, i) => ({ st, i })).filter(x => !x.st.done).slice(0, 3);
    return `<div class="steps">${next.map(x => stepBtn(g, x.st, x.i)).join('')}</div>`;
  }
  return `<div class="actions"><button class="btn primary" data-action="check-done" data-id="${g.id}">${ic('check', 18)} Marquer comme accompli</button></div>`;
}
const stepBtn = (g, st, i) => `<button class="step ${st.done ? 'on' : ''}" data-action="step-toggle" data-id="${g.id}" data-i="${i}">
  <span class="box">${st.done ? ic('check', 16) : ''}</span><span>${esc(st.text)}</span></button>`;

/* ---------- carte d'accueil (image qui varie) ---------- */
// Pour ajouter une photo : mets le fichier dans le dossier, ajoute une ligne ici et dans sw.js (FILES).
const PHOTOS = { sommet: ['Sommet', 'sommet.jpg'], desert: ['Désert au lever du soleil', 'photo-dunes.jpg'], mer: ['Falaise au coucher du soleil', 'photo-ocean.jpg'], aube: ['Sommet à l\'aube', 'photo-aube.jpg'], crepuscule: ['Crête au crépuscule', 'photo-crepuscule.jpg'], nuit: ['Nuit étoilée', 'photo-nuit.jpg'] };
const HEROES = [['auto', 'Automatique (une photo différente chaque jour)'], ...Object.entries(PHOTOS).map(([k, v]) => [k, 'Photo : ' + v[0]]), ['montagne', 'Dessin : montagne'], ['dunes', 'Dessin : dunes'], ['ocean', 'Dessin : océan'], ['none', 'Aucune image']];
const QUOTES = ["Un petit pas aujourd'hui vaut mieux qu'un grand plan oublié.", 'Chaque jour tenu te rapproche du sommet.', "Tu n'as pas besoin d'aller vite, seulement de continuer.", 'Ce que tu répètes devient ce que tu es.', "Avance sur une seule chose aujourd'hui.", 'On atteint le sommet un pas après l\'autre.', 'Ta régularité parlera plus fort que ta motivation.'];
const SKIES = { // [haut, milieu, bas, étoiles, soleil/lune]
  aube: ['#2b3a67', '#d98a6b', '#f6c48f'], jour: ['#3f87c9', '#8ec5ec', '#e6f3fb'],
  soir: ['#27407a', '#d9776b', '#f5b368'], nuit: ['#050a1a', '#13224a', '#2a3b6b']
};
function momentOfDay() { const h = new Date().getHours(); return h < 5 ? 'nuit' : h < 8 ? 'aube' : h < 17 ? 'jour' : h < 20 ? 'soir' : 'nuit'; }
function person(x, y) { // silhouette qui plante un drapeau
  return `<g transform="translate(${x} ${y})" fill="#0b0f14" stroke="#0b0f14" stroke-linecap="round"><circle cx="0" cy="-27" r="3.2" stroke="none"/>
    <path d="M-3.6 -23h7.2l1.2 11h-2.4v11h-2.4v-7h-.8v7h-2.4v-11h-2.4z" stroke="none"/>
    <path d="M3 -21l4 -9M7 -30v-18" stroke-width="1.1" fill="none"/><path d="M7 -48l14 3.5-14 4.5z" stroke="none"/></g>`;
}
function scene(kind) {
  const m = momentOfDay(), [a, b, c] = SKIES[m], night = m === 'nuit';
  const stars = night ? [[40, 30], [90, 60], [140, 22], [210, 45], [270, 25], [350, 70], [380, 35], [310, 90], [60, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff" opacity=".8"/>`).join('') : '';
  const sun = night ? '<circle cx="330" cy="48" r="9" fill="#e8ecf5"/>' : `<circle cx="${m === 'jour' ? 320 : 300}" cy="${m === 'jour' ? 50 : 100}" r="${m === 'jour' ? 12 : 16}" fill="#fff4d6" opacity=".9"/>`;
  const dark = night ? '#05070d' : '#0b0f14', mid = night ? '#0c1426' : '#1c2733';
  let land = '';
  if (kind === 'montagne') land = `<path d="M0 220V150l60-40 50 30 70-55 60 40 60-45 100 70v70z" fill="${mid}" opacity=".7"/><path d="M0 220V175l70-45 45 25 75-62 45 30 65-40 100 77v60z" fill="${dark}"/>${person(190, 93)}`;
  else if (kind === 'dunes') land = `<path d="M0 170Q100 130 200 165T400 150V220H0z" fill="${mid}"/>${person(140, 151)}<path d="M0 200Q120 150 240 190T400 175V220H0z" fill="${dark}"/>`;
  else land = `<rect y="140" width="400" height="80" fill="${mid}"/><path d="M0 150h400M40 165h320M90 182h220M140 200h120" stroke="${c}" stroke-opacity=".35" stroke-width="1.2" fill="none"/><path d="M250 220l12-72 38-16 30 6 30 22 40 6v54z" fill="${dark}"/>${person(300, 133)}`;
  return `<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>
    <rect width="400" height="220" fill="url(#sky)"/>${stars}${sun}${land}</svg>`;
}
function heroKey(dayN) {
  let k = S.hero || 'auto';
  if (k === 'none') return null;
  if (k === 'auto') { const ks = Object.keys(PHOTOS); k = ks[dayN % ks.length]; }
  return k;
}
const heroArt = k => PHOTOS[k] ? `<img src="${PHOTOS[k][1]}" alt="">` : scene(k);
function hero(y, dayN, total) {
  let k = S.hero || 'auto';
  if (k === 'none') return `<div class="year"><div class="row"><span>${y}</span><span>Jour ${dayN} sur ${total}</span></div><div class="bar"><i style="width:${dayN / total * 100}%"></i></div></div>`;
  const art = heroArt(heroKey(dayN));
  return `<section class="hero">${art}<div class="hero-txt"><p class="quote">${QUOTES[dayN % QUOTES.length]}</p>
    <div class="glass-panel slim"><div class="row"><span>${y}</span><span>Jour ${dayN} sur ${total}</span></div><div class="bar"><i style="width:${dayN / total * 100}%"></i></div></div></div></section>`;
}

function greeting() {
  return S.name ? `Bonjour ${esc(S.name)}` : 'Bonjour';
}
function viewToday() {
  const now = new Date(), y = now.getFullYear();
  const dayN = daysBetween(`${y}-01-01`, todayStr()) + 1;
  const total = (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 366 : 365;
  const list = S.goals.filter(g => isActive(g) && !isComplete(g));
  const p = pendingCount();
  const sub = list.length ? (p ? `${p} ${p > 1 ? 'objectifs demandent' : 'objectif demande'} ton attention aujourd'hui.` : "Tout est dans le rythme aujourd'hui.") : '';
  const dateLabel = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `<header class="top">
    <h1 class="hello">${greeting()}</h1>
    <p class="sub">${dateLabel}${sub ? '. ' + sub : ''}</p>
  </header>
    ${hero(y, dayN, total)}
    <div class="sec"><h2>Tâches du jour</h2><button class="btn small" data-action="tab" data-k="tasks">Toutes</button></div>
    <div class="card tasks">${S.tasks.filter(t => !t.done && t.due && t.due <= todayStr()).sort(byDue).slice(0, 6).map(taskRow).join('')}
      <form class="inline" data-form="add-task"><input type="hidden" name="due" value="${todayStr()}"><input type="text" name="title" placeholder="Ajouter une tâche pour aujourd'hui" aria-label="Nouvelle tâche" required><button class="btn primary">Ajouter</button></form></div>
    ${list.length ? `<div class="sec"><h2>À avancer</h2><button class="btn small" data-action="new">${ic('plus', 16)} Objectif</button></div>${list.map(g => card(g, 'today')).join('')}` :
      emptyState(S.goals.length ? "Tous tes objectifs actifs sont atteints. Bravo ! Tu peux en créer un nouveau." : "Tu n'as pas encore d'objectif. Commence par en créer un : le tien, avec ta mesure et ton rythme.")}`;
}
function emptyState(msg) {
  return `<div class="empty">${ic('target', 40)}<p>${msg}</p><button class="btn primary" data-action="new">${ic('plus', 18)} Créer un objectif</button></div>`;
}
/* ---------- tâches ---------- */
function dueLabel(t) {
  if (!t.due) return '';
  const d = daysBetween(todayStr(), t.due);
  return d === 0 ? "Aujourd'hui" : d === 1 ? 'Demain' : d === -1 ? 'Hier' : dateFR(t.due);
}
function taskRow(t) {
  const g = t.goal && goal(t.goal), over = !t.done && t.due && t.due < todayStr();
  const meta = [t.due ? `<span class="${over ? 'over' : ''}">${dueLabel(t)}</span>` : '', g ? esc(g.title) : ''].filter(Boolean).join(' · ');
  return `<div class="task ${t.done ? 'on' : ''}">
    <button class="tick" data-action="task-toggle" data-id="${t.id}" aria-label="${t.done ? 'Remettre à faire' : 'Marquer comme fait'}"><span class="box ${t.done ? 'on' : ''}">${t.done ? ic('check', 16) : ''}</span></button>
    <button class="task-main" data-action="task-open" data-id="${t.id}"><span class="task-title">${esc(t.title)}</span>${meta ? `<span class="meta" style="margin:0">${meta}</span>` : ''}</button></div>`;
}
/* Cocher une tâche liée fait avancer son objectif ; la décocher annule. */
function applyTask(t) {
  const g = t.goal && goal(t.goal);
  if (!g || g.status === 'archived') return false;
  const before = stats(g).complete; let ok = false;
  if (g.type === 'habit') { g.log.push({ d: todayStr(), t: t.id }); ok = true; }
  else if (g.type === 'number') { const v = parseFloat(String(t.qty).replace(',', '.')); if (v > 0) { g.log.push({ d: todayStr(), v, t: t.id }); ok = true; } }
  else if (g.type === 'steps') { const st = g.steps.find(x => !x.done); if (st) { st.done = true; st.doneAt = todayStr(); t.step = st.text; ok = true; } }
  else if (!g.done) { g.done = true; g.doneAt = todayStr(); ok = true; }
  if (!ok) return false;
  t.appliedTo = g.id;
  return !before && stats(g).complete ? 'done' : true;
}
function revertTask(t) {
  const g = t.appliedTo && goal(t.appliedTo), step = t.step;
  t.appliedTo = undefined; t.step = undefined;
  if (!g) return;
  g.log = g.log.filter(l => l.t !== t.id);
  if (g.type === 'steps' && step) { const st = g.steps.find(x => x.text === step && x.done); if (st) { st.done = false; st.doneAt = undefined; } }
  if (g.type === 'check' && g.done) { g.done = false; g.doneAt = undefined; }
}
function updateGoalHint(form) {
  const g = goal(form.elements.goal.value), hint = form.querySelector('.goal-hint'), qty = form.querySelector('.qty');
  if (!hint) return;
  const txt = !g ? '' : g.type === 'habit' ? "Cocher cette tâche ajoutera 1 fois à l'objectif." :
    g.type === 'number' ? `Cocher cette tâche ajoutera la quantité indiquée${g.unit ? ' (en ' + g.unit + ')' : ''}.` :
    g.type === 'steps' ? "Cocher cette tâche validera la prochaine étape de l'objectif." : "Cocher cette tâche marquera l'objectif comme accompli.";
  hint.textContent = txt; hint.hidden = !txt;
  if (qty) qty.hidden = !(g && g.type === 'number');
}
const byDue = (a, b) => (a.due || '').localeCompare(b.due || '');
function viewTasks() {
  const t0 = todayStr(), open = S.tasks.filter(t => !t.done), done = S.tasks.filter(t => t.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  const sec = (title, list) => list.length ? `<div class="sec"><h2>${title}</h2><span class="hint" style="margin:0">${list.length}</span></div><div class="card tasks">${list.map(taskRow).join('')}</div>` : '';
  const goals = S.goals.filter(g => g.status !== 'archived');
  return `<header class="top"><h1 class="hello">Tâches</h1><p class="sub">${open.length ? `${open.length} à faire` : 'Rien à faire pour le moment.'}</p></header>
    <form class="card" data-form="add-task">
      <div class="field"><label for="tTitle">Nouvelle tâche</label><input type="text" id="tTitle" name="title" placeholder="Ex. : Appeler le comptable" required></div>
      <div class="two"><div class="field"><label for="tDue">Pour le</label><input type="date" id="tDue" name="due" value="${t0}"></div>
        <div class="field"><label for="tGoal">Objectif lié</label><select id="tGoal" name="goal"><option value="">Aucun</option>${goals.map(g => `<option value="${g.id}">${esc(g.title)}</option>`).join('')}</select></div></div>
      <div class="field qty" hidden><label for="tQty">Quantité ajoutée</label><input type="number" step="any" inputmode="decimal" id="tQty" name="qty" value=""></div>
      <p class="hint goal-hint" hidden style="margin:-4px 0 14px"></p>
      <button class="btn primary" style="width:100%">${ic('plus', 18)} Ajouter</button></form>
    ${sec('En retard', open.filter(t => t.due && t.due < t0).sort(byDue))}${sec("Aujourd'hui", open.filter(t => t.due === t0))}${sec('À venir', open.filter(t => t.due && t.due > t0).sort(byDue))}${sec('Sans date', open.filter(t => !t.due))}
    ${done.length ? `<div class="sec"><h2>Terminées</h2><button class="btn small" data-action="clear-done">Effacer</button></div><div class="card tasks">${done.slice(0, 15).map(taskRow).join('')}</div>` : ''}`;
}
function taskForm(id) {
  const t = task(id); if (!t) return closeSheet();
  sheet.innerHTML = `<div class="sheet-h"><h2>Modifier la tâche</h2><button class="ibtn" data-action="close" aria-label="Fermer">${ic('x')}</button></div>
    <form data-form="task" data-id="${t.id}">
    <div class="field"><label for="eTitle">Tâche</label><input type="text" id="eTitle" name="title" value="${esc(t.title)}" required></div>
    <div class="two"><div class="field"><label for="eDue">Pour le</label><input type="date" id="eDue" name="due" value="${t.due || ''}"></div>
      <div class="field"><label for="eGoal">Objectif lié</label><select id="eGoal" name="goal"><option value="">Aucun</option>${S.goals.filter(g => g.status !== 'archived').map(g => `<option value="${g.id}" ${t.goal === g.id ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div></div>
    <div class="field qty" hidden><label for="eQty">Quantité ajoutée</label><input type="number" step="any" inputmode="decimal" id="eQty" name="qty" value="${esc(t.qty || '')}"></div>
      <p class="hint goal-hint" hidden style="margin:-4px 0 14px"></p>
    <button class="btn primary" style="width:100%">Enregistrer</button></form>
    <div class="grid-actions"><button class="btn danger" data-action="task-del" data-id="${t.id}">${ic('trash', 18)} Supprimer</button></div>`;
  updateGoalHint($('form[data-form=task]'));
}
const FILTERS = [['active', 'Actifs'], ['done', 'Atteints'], ['paused', 'En pause'], ['archived', 'Archivés']];
function filterGoals(f) {
  return S.goals.filter(g => {
    if (f === 'archived') return g.status === 'archived';
    if (g.status === 'archived') return false;
    if (f === 'paused') return g.status === 'paused';
    if (f === 'done') return isComplete(g);
    return g.status === 'active' && !isComplete(g);
  });
}
const SORTS = [['manual', 'Mon ordre'], ['deadline', 'Échéance proche'], ['late', 'En retard d\'abord'], ['progress', 'Moins avancés d\'abord']];
function sortGoals(list) {
  const l = [...list], st = g => stats(g);
  if (ui.sort === 'deadline') l.sort((a, b) => a.end.localeCompare(b.end));
  if (ui.sort === 'progress') l.sort((a, b) => st(a).pct - st(b).pct);
  if (ui.sort === 'late') l.sort((a, b) => st(a).gap / st(a).total - st(b).gap / st(b).total);
  return l;
}
function summary() {
  const all = S.goals.filter(g => g.status !== 'archived');
  if (!all.length) return '';
  const done = all.filter(isComplete).length;
  const act = all.filter(g => isActive(g) && !isComplete(g));
  const late = act.filter(g => { const s = stats(g); return s.started && s.gap < -s.total * 0.02; }).length;
  const avg = all.reduce((a, g) => a + stats(g).pct, 0) / all.length;
  return `<div class="glass-panel" aria-label="Résumé"><div class="stats">
    <div><b>${act.length}</b><span>en cours</span></div><div><b>${done}</b><span>atteints</span></div><div><b>${late}</b><span>en retard</span></div></div>
    <div class="pace" style="margin:0 0 8px"><span>Progression moyenne</span><span>${Math.round(avg * 100)} %</span></div>
    <div class="bar"><i style="width:${avg * 100}%"></i></div></div>`;
}
function banner() {
  const y = new Date().getFullYear(), dayN = daysBetween(`${y}-01-01`, todayStr()) + 1;
  const k = heroKey(dayN + 1), sm = summary();
  return `<section class="banner ${sm ? '' : 'short'}">${k ? heroArt(k) : ''}<div class="banner-in"><div class="banner-top"><h1 class="hello">Objectifs</h1>
    <button class="glass" data-action="new">${ic('plus', 16)} Nouveau</button></div>${sm}</div></section>`;
}
function viewList() {
  const base = filterGoals(ui.filter);
  const catKey = g => cat(g.cat) ? g.cat : 'none';
  const present = S.categories.filter(c => base.some(g => catKey(g) === c.id));
  const hasNone = base.some(g => catKey(g) === 'none');
  if (ui.catf !== 'all' && !present.some(c => c.id === ui.catf) && !(ui.catf === 'none' && hasNone)) ui.catf = 'all';
  const list = sortGoals(ui.catf === 'all' ? base : base.filter(g => catKey(g) === ui.catf));
  const seg = `<div class="seg">${FILTERS.map(([k, l]) => `<button class="${ui.filter === k ? 'on' : ''}" data-action="filter" data-k="${k}">${l} (${filterGoals(k).length})</button>`).join('')}</div>`;
  const chips = present.length + (hasNone ? 1 : 0) > 1 ? `<div class="seg small"><button class="${ui.catf === 'all' ? 'on' : ''}" data-action="catf" data-k="all">Toutes</button>
    ${present.map(c => `<button class="${ui.catf === c.id ? 'on' : ''}" data-action="catf" data-k="${c.id}"><span class="dot" style="background:${c.color};display:inline-block;margin-right:6px"></span>${esc(c.name)}</button>`).join('')}
    ${hasNone ? `<button class="${ui.catf === 'none' ? 'on' : ''}" data-action="catf" data-k="none">Sans catégorie</button>` : ''}</div>` : '';
  const tools = base.length > 1 ? `<div class="tools"><select data-change="sort" aria-label="Trier les objectifs">${SORTS.map(([k, l]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${ui.sort === 'manual' ? `<button class="btn ${ui.reorder ? 'primary' : ''}" data-action="toggle-reorder">${ui.reorder ? 'Terminé' : 'Réorganiser'}</button>` : ''}</div>` : '';
  let body = '';
  if (!list.length) body = S.goals.length ? `<p class="empty">Rien ici pour l'instant.</p>` : emptyState("Tu n'as pas encore d'objectif.");
  else if (ui.sort !== 'manual') body = list.map(g => card(g, 'list')).join('');
  else {
    body = [...S.categories.map(c => c.id), 'none'].map(id => {
      const gs = list.filter(g => catKey(g) === id);
      if (!gs.length) return '';
      const c = cat(id), avg = gs.reduce((a, g) => a + stats(g).pct, 0) / gs.length;
      return `<div class="sec"><h2>${c ? esc(c.name) : 'Sans catégorie'}</h2><span class="hint" style="margin:0">${gs.length} · ${Math.round(avg * 100)} %</span></div>${gs.map(g => card(g, 'list')).join('')}`;
    }).join('');
  }
  return `${banner()}${seg}${chips}${tools}${body}`;
}
function weekActions(wk) {
  const end = fmt(new Date(parse(wk).getTime() + 6 * DAY));
  const inWeek = d => d && d >= wk && d <= end;
  let n = 0;
  S.goals.forEach(g => {
    n += g.log.filter(l => inWeek(l.d)).length;
    n += g.steps.filter(s => inWeek(s.doneAt)).length;
    if (inWeek(g.doneAt)) n++;
  });
  n += S.tasks.filter(t => inWeek(t.doneAt)).length;
  return n;
}
function viewReview() {
  const wk = mondayOf(todayStr()), r = S.reviews[wk] || {};
  const n = weekActions(wk);
  const past = Object.keys(S.reviews).filter(k => k !== wk && Object.values(S.reviews[k]).some(v => v && v.trim())).sort().reverse();
  return `<header class="top"><h1 class="hello">Bilan de la semaine</h1>
    <p class="sub">Semaine du ${dateFR(wk)}. ${n ? `${n} action${n > 1 ? 's' : ''} enregistrée${n > 1 ? 's' : ''} cette semaine.` : "Aucune action enregistrée pour l'instant."}</p></header>
    ${S.questions.map((q, i) => `<div class="field"><label for="q${i}">${esc(q)}</label><textarea id="q${i}" data-review="${i}">${esc(r[q] || '')}</textarea></div>`).join('')}
    ${S.questions.length ? '' : '<p class="empty">Aucune question. Ajoutes-en dans les réglages.</p>'}
    ${past.length ? `<div class="sec"><h2>Bilans précédents</h2></div>${past.map(k => `<details class="past"><summary>Semaine du ${dateFR(k)}</summary>${Object.entries(S.reviews[k]).filter(([, v]) => v && v.trim()).map(([q, v]) => `<p><b>${esc(q)}</b>${esc(v)}</p>`).join('')}</details>`).join('')}` : ''}`;
}
function viewSettings() {
  const notifOk = 'Notification' in window;
  return `<header class="top"><h1 class="hello">Réglages</h1></header>
    <div class="field"><label for="sName">Ton prénom</label><input type="text" id="sName" data-change="name" value="${esc(S.name)}" autocomplete="given-name"></div>
    <div class="field"><label for="sTheme">Apparence</label><select id="sTheme" data-change="theme">
      ${[['auto', 'Automatique'], ['dark', 'Sombre'], ['light', 'Clair']].map(([v, l]) => `<option value="${v}" ${S.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label for="sHero">Image de l'accueil</label><select id="sHero" data-change="hero">
      ${HEROES.map(([v, l]) => `<option value="${v}" ${(S.hero || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="sec"><h2>Catégories</h2></div>
    ${S.categories.map(c => `<div class="row-set"><input type="color" value="${c.color}" data-change="cat-color" data-id="${c.id}" aria-label="Couleur de ${esc(c.name)}">
      <input type="text" value="${esc(c.name)}" data-change="cat-name" data-id="${c.id}" aria-label="Nom de la catégorie">
      <button class="ibtn" data-action="del-cat" data-id="${c.id}" aria-label="Supprimer la catégorie">${ic('trash', 20)}</button></div>`).join('')}
    <form class="row-set" data-form="add-cat"><input type="text" name="name" placeholder="Nouvelle catégorie" aria-label="Nom de la nouvelle catégorie" required><button class="btn">${ic('plus', 18)} Ajouter</button></form>
    <div class="sec"><h2>Questions du bilan</h2></div>
    <div class="field"><label for="sQ">Une question par ligne</label><textarea id="sQ" data-change="questions">${esc(S.questions.join('\n'))}</textarea></div>
    <div class="sec"><h2>Rappel quotidien</h2></div>
    ${notifOk ? `<div class="row-set"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-change="remind-on" ${S.reminder.on ? 'checked' : ''}> Me rappeler chaque jour</label>
      <input type="time" value="${S.reminder.time}" data-change="remind-time" style="width:130px" aria-label="Heure du rappel"></div>
      <p class="hint">Le rappel s'affiche quand l'application est ouverte ou en arrière-plan après cette heure. Sans serveur, un téléphone fermé ne peut pas en recevoir.</p>` : '<p class="hint">Ton navigateur ne gère pas les notifications.</p>'}
    <div class="sec"><h2>Sauvegarde</h2></div>
    <p class="hint">Tes données restent sur ce téléphone. Fais une sauvegarde de temps en temps : elle te permet de les retrouver si tu changes de téléphone.</p>
    <div class="grid-actions"><button class="btn" data-action="export">${ic('download', 18)} Exporter</button><button class="btn" data-action="import">${ic('upload', 18)} Importer</button>
    <button class="btn danger" data-action="reset">${ic('trash', 18)} Tout effacer</button></div>`;
}
function renderNav() {
  const tabs = [['today', 'Aujourd\'hui', 'sun'], ['goals', 'Objectifs', 'target'], ['tasks', 'Tâches', 'list'], ['review', 'Bilan', 'edit'], ['settings', 'Réglages', 'sliders']];
  $('#nav').innerHTML = tabs.map(([k, l, i]) => `<button class="${ui.tab === k ? 'on' : ''}" data-action="tab" data-k="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${ic(i, 24)}<span>${l}</span></button>`).join('');
}
function render() {
  const views = { today: viewToday, goals: viewList, tasks: viewTasks, review: viewReview, settings: viewSettings };
  $('#app').innerHTML = views[ui.tab]();
  renderNav();
  applyTheme();
  document.querySelectorAll('#app form select[name=goal]').forEach(sel => updateGoalHint(sel.form));
  if ($('#sheet').open && ui.sheet) ui.sheet();
}
function applyTheme() {
  const r = document.documentElement;
  if (S.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.theme);
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]').content = dark ? '#0a0a0a' : '#f6f6f6';
}

/* ---------- feuille (détail et formulaire) ---------- */
const sheet = $('#sheet');
function openSheet(fn) { ui.sheet = fn; fn(); if (!sheet.open) sheet.showModal(); }
function closeSheet() { ui.sheet = null; if (sheet.open) sheet.close(); }
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

function detail(id) {
  const g = goal(id); if (!g) return closeSheet();
  const s = stats(g), c = cat(g.cat);
  const logs = g.type === 'number' || g.type === 'habit' ? g.log.map((l, i) => ({ l, i })).reverse().slice(0, 15) : [];
  sheet.innerHTML = `<div class="sheet-h"><h2>${esc(g.title)}</h2><button class="ibtn" data-action="close" aria-label="Fermer">${ic('x')}</button></div>
    <div class="block"><div class="meta" style="margin:0">${c ? `<span class="dot" style="background:${c.color}"></span>${esc(c.name)} · ` : ''}${dateFR(g.start)} au ${dateFR(g.end)}${g.status === 'paused' ? ' · en pause' : ''}${g.status === 'archived' ? ' · archivé' : ''}</div>
      <div class="bar"><i style="width:${s.pct * 100}%"></i></div>
      <div class="pace"><span>${paceText(g, s)}</span><span>${Math.round(s.pct * 100)} %</span></div></div>
    ${g.why ? `<div class="block"><h3>Mon pourquoi</h3><p>${esc(g.why)}</p></div>` : ''}
    ${g.reward ? `<div class="block"><h3>Ma récompense</h3><p>${esc(g.reward)}</p></div>` : ''}
    ${g.type === 'steps' ? `<div class="block"><h3>Étapes</h3><div class="steps">${g.steps.map((st, i) => stepBtn(g, st, i)).join('')}</div></div>` : ''}
    ${logs.length ? `<div class="block"><h3>Historique</h3>${logs.map(({ l, i }) => `<div class="log"><span>${dateFR(l.d)}${g.type === 'number' ? ' · ' + num(l.v) + ' ' + esc(g.unit) : ''}</span>
      <button class="ibtn" data-action="log-del" data-id="${g.id}" data-i="${i}" aria-label="Supprimer cette entrée">${ic('x', 16)}</button></div>`).join('')}</div>` : ''}
    <div class="grid-actions">
      <button class="btn" data-action="edit" data-id="${g.id}">${ic('edit', 18)} Modifier</button>
      ${g.status === 'active' ? `<button class="btn" data-action="pause" data-id="${g.id}">${ic('pause', 18)} Mettre en pause</button>` : ''}
      ${g.status === 'paused' ? `<button class="btn" data-action="resume" data-id="${g.id}">${ic('play', 18)} Reprendre</button>` : ''}
      ${g.status !== 'archived' ? `<button class="btn" data-action="archive" data-id="${g.id}">${ic('archive', 18)} Archiver</button>` : `<button class="btn" data-action="resume" data-id="${g.id}">${ic('play', 18)} Réactiver</button>`}
      <button class="btn danger" data-action="delete" data-id="${g.id}">${ic('trash', 18)} Supprimer</button></div>`;
}
function form(id) {
  const g = id ? goal(id) : null;
  const t = g ? g.type : 'number';
  const v = k => esc(g ? (g[k] ?? '') : '');
  const nowD = new Date();
  const year = nowD.getMonth() === 11 ? nowD.getFullYear() + 1 : nowD.getFullYear(); // en décembre, on vise l'année suivante
  const TYPES = [['number', 'Un nombre à atteindre (livres, FC, kg…)'], ['habit', 'Une habitude à répéter'], ['steps', 'Une liste d\'étapes à cocher'], ['check', 'Simplement fait / pas fait']];
  sheet.innerHTML = `<div class="sheet-h"><h2>${g ? 'Modifier' : 'Nouvel objectif'}</h2><button class="ibtn" data-action="close" aria-label="Fermer">${ic('x')}</button></div>
  <form class="goal-form" data-form="goal" data-type="${t}" novalidate>
    <input type="hidden" name="id" value="${g ? g.id : ''}">
    <div class="field"><label for="gTitle">Mon objectif</label><input type="text" id="gTitle" name="title" value="${v('title')}" placeholder="Ex. : Lire 12 livres" required></div>
    <div class="field"><label for="gCat">Catégorie</label><select id="gCat" name="cat"><option value="">Aucune</option>
      ${S.categories.map(c => `<option value="${c.id}" ${g && g.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="gType">Comment je mesure ?</label>
      ${g ? `<input type="hidden" name="type" value="${t}"><p>${TYPES.find(x => x[0] === t)[1]}</p>` :
        `<select id="gType" name="type">${TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>`}</div>
    <div class="two" data-for="number"><div class="field"><label for="gTarget">Cible</label><input type="number" step="any" inputmode="decimal" id="gTarget" name="target" value="${g && g.type === 'number' ? g.target : ''}" placeholder="12"></div>
      <div class="field"><label for="gUnit">Unité</label><input type="text" id="gUnit" name="unit" value="${g && g.type === 'number' ? v('unit') : ''}" placeholder="livres"></div></div>
    <div class="two" data-for="habit"><div class="field"><label for="gTimes">Combien de fois</label><input type="number" min="1" inputmode="numeric" id="gTimes" name="times" value="${g && g.type === 'habit' ? g.times : 3}"></div>
      <div class="field"><label for="gFreq">Rythme</label><select id="gFreq" name="freq">${Object.entries(FREQ_NAME).map(([k, l]) => `<option value="${k}" ${g && g.freq === k || !g && k === 'week' ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="field" data-for="steps"><label for="gSteps">Étapes (une par ligne)</label><textarea id="gSteps" name="steps">${g && g.type === 'steps' ? esc(g.steps.map(s => s.text).join('\n')) : ''}</textarea></div>
    <div class="two"><div class="field"><label for="gStart">Début</label><input type="date" id="gStart" name="start" value="${g ? g.start : todayStr()}"></div>
      <div class="field"><label for="gEnd">Échéance</label><input type="date" id="gEnd" name="end" value="${g ? g.end : year + '-12-31'}"></div></div>
    <div class="field"><label for="gWhy">Mon pourquoi</label><textarea id="gWhy" name="why" placeholder="Pourquoi cet objectif compte pour moi">${v('why')}</textarea></div>
    <div class="field"><label for="gReward">Ma récompense (facultatif)</label><input type="text" id="gReward" name="reward" value="${v('reward')}"></div>
    <p class="hint" id="formErr" role="alert" style="color:#d04a4a;margin:0 0 12px"></p>
    <button class="btn primary" style="width:100%">${g ? 'Enregistrer' : 'Créer l\'objectif'}</button>
  </form>`;
}
function saveGoal(f) {
  const d = Object.fromEntries(new FormData(f));
  const err = m => { $('#formErr').textContent = m; return false; };
  d.title = (d.title || '').trim();
  if (!d.title) return err('Donne un nom à ton objectif.');
  if (!d.start || !d.end || d.end < d.start) return err("L'échéance doit être après le début.");
  const base = { title: d.title, cat: d.cat, type: d.type, start: d.start, end: d.end, why: d.why.trim(), reward: d.reward.trim() };
  if (d.type === 'number') {
    const t = parseFloat(String(d.target).replace(',', '.'));
    if (!(t > 0)) return err('Indique une cible supérieure à zéro.');
    Object.assign(base, { target: t, unit: d.unit.trim() });
  } else if (d.type === 'habit') {
    const n = parseInt(d.times, 10);
    if (!(n >= 1)) return err('Indique au moins une fois.');
    Object.assign(base, { times: n, freq: d.freq });
  }
  let steps = [];
  if (d.type === 'steps') {
    steps = d.steps.split('\n').map(s => s.trim()).filter(Boolean);
    if (!steps.length) return err('Ajoute au moins une étape.');
  }
  if (d.id) {
    const g = goal(d.id);
    const old = g.steps || [];
    Object.assign(g, base);
    if (d.type === 'steps') g.steps = steps.map(text => old.find(o => o.text === text) || { text, done: false });
  } else {
    S.goals.push({ id: uid(), status: 'active', log: [], done: false, steps: steps.map(text => ({ text, done: false })), createdAt: todayStr(), ...base });
  }
  save(); closeSheet(); render(); toast(d.id ? 'Objectif modifié' : 'Objectif créé');
}

/* ---------- événements ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]'); if (!b) return;
  const a = b.dataset.action, id = b.dataset.id, g = id && goal(id);
  const refresh = () => { render(); };
  switch (a) {
    case 'tab': ui.tab = b.dataset.k; render(); scrollTo(0, 0); break;
    case 'filter': ui.filter = b.dataset.k; render(); break;
    case 'task-toggle': {
      const t = task(id); t.done = !t.done; t.doneAt = t.done ? todayStr() : undefined;
      const r = t.done ? applyTask(t) : (revertTask(t), false);
      save(); render();
      if (r === 'done') { const g = goal(t.appliedTo); toast(`Objectif atteint : ${g.title}${g.reward ? '. Ta récompense : ' + g.reward : ''}`, 5000); }
      else if (r) toast(`Objectif mis à jour : ${goal(t.appliedTo).title}`);
      break;
    }
    case 'task-open': openSheet(() => taskForm(id)); break;
    case 'task-del': S.tasks = S.tasks.filter(t => t.id !== id); save(); closeSheet(); render(); toast('Tâche supprimée'); break;
    case 'clear-done': if (confirm('Effacer toutes les tâches terminées ?')) { S.tasks = S.tasks.filter(t => !t.done); save(); render(); } break;
    case 'catf': ui.catf = b.dataset.k; render(); break;
    case 'toggle-reorder': ui.reorder = !ui.reorder; render(); break;
    case 'new': openSheet(() => form()); break;
    case 'open': openSheet(() => detail(id)); break;
    case 'edit': openSheet(() => form(id)); break;
    case 'close': closeSheet(); break;
    case 'habit-add': mutate(g, x => x.log.push({ d: todayStr() })); refresh(); break;
    case 'habit-undo': { const i = g.log.map(l => l.d).lastIndexOf(todayStr()); if (i >= 0) { g.log.splice(i, 1); save(); } refresh(); break; }
    case 'check-done': mutate(g, x => { x.done = true; x.doneAt = todayStr(); }); refresh(); break;
    case 'step-toggle': { const st = g.steps[+b.dataset.i]; mutate(g, () => { st.done = !st.done; st.doneAt = st.done ? todayStr() : undefined; }); refresh(); break; }
    case 'log-del': g.log.splice(+b.dataset.i, 1); save(); refresh(); break;
    case 'pause': g.status = 'paused'; save(); refresh(); break;
    case 'resume': g.status = 'active'; save(); refresh(); break;
    case 'archive': g.status = 'archived'; save(); refresh(); break;
    case 'delete': if (confirm(`Supprimer « ${g.title} » ? Cette action est définitive.`)) { S.goals = S.goals.filter(x => x !== g); save(); closeSheet(); render(); } break;
    case 'up': case 'down': moveGoal(g, a === 'up' ? -1 : 1); break;
    case 'del-cat': if (confirm('Supprimer cette catégorie ? Les objectifs liés passeront dans « Sans catégorie ».')) { S.categories = S.categories.filter(c => c.id !== id); save(); render(); } break;
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'reset': if (confirm('Effacer tous tes objectifs et réglages ? Pense à exporter une sauvegarde avant.')) { S = defaults(); save(); render(); } break;
  }
  if (sheet.open && ['step-toggle', 'log-del', 'pause', 'resume', 'archive'].includes(a)) detail(id);
});
function moveGoal(g, dir) {
  const list = filterGoals(ui.filter), i = list.indexOf(g), o = list[i + dir];
  if (!o) return;
  const a = S.goals.indexOf(g), b = S.goals.indexOf(o);
  [S.goals[a], S.goals[b]] = [S.goals[b], S.goals[a]];
  save(); render();
}
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form;
  if (k === 'goal') saveGoal(f);
  if (k === 'add-value') {
    const g = goal(f.dataset.id), v = parseFloat(String(new FormData(f).get('v')).replace(',', '.'));
    if (v > 0) { mutate(g, x => x.log.push({ d: todayStr(), v })); render(); }
  }
  if (k === 'add-task') {
    const d = Object.fromEntries(new FormData(f)), title = (d.title || '').trim();
    if (title) { S.tasks.push({ id: uid(), title, due: d.due || '', goal: d.goal || '', qty: d.qty || '', done: false, createdAt: todayStr() }); save(); render(); toast('Tâche ajoutée'); }
  }
  if (k === 'task') {
    const d = Object.fromEntries(new FormData(f)), t = task(f.dataset.id), title = (d.title || '').trim();
    if (t && title) { Object.assign(t, { title, due: d.due || '', goal: d.goal || '', qty: d.qty || '' }); save(); closeSheet(); render(); }
  }
  if (k === 'add-cat') {
    const name = new FormData(f).get('name').trim();
    if (name) { S.categories.push({ id: uid(), name, color: COLORS[S.categories.length % COLORS.length] }); save(); render(); }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('select[name=goal]')) { updateGoalHint(t.form); return; }
  if (t.matches('#gType')) { t.form.dataset.type = t.value; return; }
  if (t.id === 'importFile') return importData(t.files[0]);
  const k = t.dataset.change; if (!k) return;
  const c = t.dataset.id && cat(t.dataset.id);
  if (k === 'name') { S.name = t.value.trim(); S.nameSet = true; }
  if (k === 'theme') S.theme = t.value;
  if (k === 'hero') S.hero = t.value;
  if (k === 'sort') { ui.sort = t.value; render(); return; }
  if (k === 'cat-name' && c) c.name = t.value.trim() || c.name;
  if (k === 'cat-color' && c) c.color = t.value;
  if (k === 'questions') S.questions = t.value.split('\n').map(s => s.trim()).filter(Boolean);
  if (k === 'remind-time') S.reminder.time = t.value || '20:00';
  if (k === 'remind-on') {
    if (t.checked && 'Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission().then(p => { S.reminder.on = p === 'granted'; if (p !== 'granted') toast('Notifications refusées par le navigateur'); save(); render(); });
      return;
    }
    S.reminder.on = t.checked;
  }
  save(); render();
});
document.addEventListener('input', e => {
  const i = e.target.dataset.review; if (i === undefined) return;
  const wk = mondayOf(todayStr());
  (S.reviews[wk] = S.reviews[wk] || {})[S.questions[+i]] = e.target.value;
  save();
});

/* ---------- sauvegarde ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `mes-objectifs-${todayStr()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Sauvegarde exportée');
}
function importData(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || !Array.isArray(d.goals) || !Array.isArray(d.categories)) throw 0;
      if (!confirm('Remplacer tes données actuelles par cette sauvegarde ?')) return;
      S = { ...defaults(), ...d, v: 1 }; save(); render(); toast('Sauvegarde importée');
    } catch (e) { toast("Ce fichier n'est pas une sauvegarde valide"); }
    $('#importFile').value = '';
  };
  r.readAsText(file);
}

/* ---------- rappel quotidien ---------- */
async function maybeRemind() {
  const r = S.reminder;
  if (!r.on || !('Notification' in window) || Notification.permission !== 'granted') return;
  const t = todayStr(); if (r.last === t) return;
  const [h, m] = r.time.split(':').map(Number), now = new Date();
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
  const n = pendingCount(); if (!n) return;
  r.last = t; save();
  const body = `${n} ${n > 1 ? 'objectifs demandent' : 'objectif demande'} ton attention aujourd'hui.`;
  const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
  if (reg) reg.showNotification('Mes objectifs', { body, icon: 'icon-192.png', tag: 'daily' });
  else new Notification('Mes objectifs', { body });
}

/* ---------- démarrage ---------- */
render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!sheet.open && ui.tab !== 'review') render(); maybeRemind(); } });
setInterval(maybeRemind, 60000);
maybeRemind();
