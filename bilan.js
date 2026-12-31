'use strict';
/* Bilan : semaine, habitudes (conclusions), livre de l'année et citations.
   Chargé avant app.js ; les fonctions ne s'exécutent qu'une fois l'application démarrée. */

const addDays = (ds, n) => { const d = parse(ds); d.setDate(d.getDate() + n); return fmt(d); };
const DAYNAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const shortFR = ds => parse(ds).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const plural = (n, a, b) => n > 1 ? b : a;
const unitN = (u, n) => (u && n === 1 && /s$/.test(u)) ? u.slice(0, -1) : u; // « 1 livres » -> « 1 livre »

/* ---------- citations ---------- */
const BUILTIN_QUOTES = [
  { text: "Un petit pas aujourd'hui vaut mieux qu'un grand plan oublié." },
  { text: 'Chaque jour tenu te rapproche du sommet.' },
  { text: "Tu n'as pas besoin d'aller vite, seulement de continuer." },
  { text: 'Ce que tu répètes devient ce que tu es.' },
  { text: "Avance sur une seule chose aujourd'hui." },
  { text: "On atteint le sommet un pas après l'autre." },
  { text: 'Ta régularité parlera plus fort que ta motivation.' },
  { text: 'Le chemin se construit en marchant, pas en regardant la carte.' },
  { text: 'Petit à petit, l\'oiseau fait son nid.', by: 'Proverbe' },
  { text: "Rome ne s'est pas faite en un jour.", by: 'Proverbe' },
  { text: "C'est en forgeant qu'on devient forgeron.", by: 'Proverbe' },
  { text: "Il n'est jamais trop tard pour bien faire.", by: 'Proverbe' },
  { text: "Goutte à goutte, l'eau creuse la pierre.", by: 'Proverbe' },
  { text: 'Les petits ruisseaux font les grandes rivières.', by: 'Proverbe' },
  { text: "Qui n'avance pas recule.", by: 'Proverbe' },
  { text: 'Tout vient à point à qui sait attendre.', by: 'Proverbe' },
  { text: 'Là où il y a une volonté, il y a un chemin.', by: 'Proverbe' },
  { text: 'Un voyage de mille lieues commence toujours par un pas.', by: 'Lao Tseu' },
  { text: 'Si tu veux aller vite, marche seul ; si tu veux aller loin, marchons ensemble.', by: 'Proverbe africain' },
  { text: 'Celui qui déplace une montagne commence par déplacer de petites pierres.', by: 'Proverbe chinois' },
  { text: 'On ne traverse pas la rivière avant d\'y être arrivé : fais le prochain pas.' },
  { text: 'Un objectif sans date reste un rêve ; une date sans action reste une promesse.' },
  { text: "Ce qui se mesure s'améliore : alors note ce que tu fais." },
  { text: 'Les jours difficiles comptent autant que les bons : ils prouvent que tu es revenu.' }
];
const quotePool = () => [...(S.quotes || []), ...BUILTIN_QUOTES];
const quoteAt = i => { const p = quotePool(); return p[((i % p.length) + p.length) % p.length]; };
function heroQuote(dayN) {
  const q = quoteAt(dayN);
  return `${esc(q.text)}${q.by ? `<span class="by">${esc(q.by)}</span>` : ''}`;
}

/* ---------- activité (tout ce qui est daté) ---------- */
function events() {
  const ev = [];
  S.goals.forEach(g => {
    g.log.forEach(l => ev.push({ d: l.d, g: g.id, v: l.v }));
    g.steps.forEach(s => s.doneAt && ev.push({ d: s.doneAt, g: g.id }));
    if (g.type === 'check' && g.doneAt) ev.push({ d: g.doneAt, g: g.id });
  });
  S.tasks.forEach(t => t.doneAt && !t.appliedTo && ev.push({ d: t.doneAt, t: t.id }));
  return ev;
}
function dayCounts(ev = events()) { const c = {}; ev.forEach(e => { c[e.d] = (c[e.d] || 0) + 1; }); return c; }
const countBetween = (ev, a, b) => ev.filter(e => e.d >= a && e.d <= b).length;
function streaks(c) {
  const t = todayStr(); let cur = 0, d = c[t] ? t : addDays(t, -1);
  while (c[d] > 0) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  Object.keys(c).sort().forEach(x => { run = prev && daysBetween(prev, x) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = x; });
  return { cur, best };
}
function weekActivity(wk) {
  const end = addDays(wk, 6), inW = d => d && d >= wk && d <= end, rows = [];
  S.goals.forEach(g => {
    let n = 0, text = '';
    if (g.type === 'number') { const l = g.log.filter(x => inW(x.d)); n = l.length; text = `+${num(l.reduce((a, x) => a + x.v, 0))} ${g.unit || ''}`.trim(); }
    else if (g.type === 'habit') { n = g.log.filter(x => inW(x.d)).length; text = `${n} ${plural(n, 'fois', 'fois')}`; }
    else if (g.type === 'steps') { n = g.steps.filter(x => inW(x.doneAt)).length; text = `${n} ${plural(n, 'étape validée', 'étapes validées')}`; }
    else if (inW(g.doneAt)) { n = 1; text = 'Accompli'; }
    if (n) rows.push({ label: g.title, text, n });
  });
  const tk = S.tasks.filter(t => inW(t.doneAt) && !t.appliedTo).length;
  if (tk) rows.push({ label: 'Tâches', text: `${tk} ${plural(tk, 'terminée', 'terminées')}`, n: tk });
  return rows;
}

/* ---------- conclusions sur les habitudes ---------- */
function insights() {
  const ev = events(), out = [], t = todayStr();
  if (ev.length < 3) return out;
  const wd = Array(7).fill(0); ev.forEach(e => { wd[(parse(e.d).getDay() + 6) % 7]++; });
  const mx = Math.max(...wd), mn = Math.min(...wd), hi = wd.indexOf(mx), lo = wd.indexOf(mn);
  out.push(`Ton jour le plus actif est le ${DAYNAMES[hi]} (${mx} ${plural(mx, 'action', 'actions')} au total).`);
  if (hi !== lo && mn < mx / 2) out.push(`Le ${DAYNAMES[lo]} est ton jour le plus calme (${mn}) : c'est là que tu peux gagner du terrain.`);
  const c = dayCounts(ev), st = streaks(c);
  if (st.cur >= 2) out.push(`Tu es sur une série de ${st.cur} jours d'affilée. Ta meilleure série est de ${st.best} jours.`);
  else if (st.best >= 2) out.push(`Ta meilleure série est de ${st.best} jours d'affilée. Une nouvelle commence dès aujourd'hui.`);
  const a = countBetween(ev, addDays(t, -27), t), b = countBetween(ev, addDays(t, -55), addDays(t, -28));
  if (b > 0) {
    const p = Math.round((a - b) / b * 100);
    out.push(`Ces 4 dernières semaines : ${a} actions, contre ${b} les 4 semaines d'avant (${p >= 0 ? '+' : ''}${p} %). ${p >= 10 ? 'Tu accélères.' : p <= -10 ? 'Le rythme a baissé : choisis une petite action facile pour repartir.' : 'Ton rythme est stable.'}`);
  } else if (a > 0) out.push(`Tu as démarré : ${a} ${plural(a, 'action', 'actions')} sur les 4 dernières semaines.`);
  const reg = S.goals.filter(g => g.status !== 'archived').map(g => ({ g, days: new Set(ev.filter(e => e.g === g.id && e.d >= addDays(t, -27)).map(e => e.d)).size })).sort((x, y) => y.days - x.days);
  if (reg.length && reg[0].days >= 3) out.push(`Ton objectif le plus régulier : « ${reg[0].g.title} » (${reg[0].days} jours actifs sur 28).`);
  const idle = S.goals.filter(g => g.status === 'active' && !stats(g).complete && stats(g).started && !ev.some(e => e.g === g.id && e.d >= addDays(t, -13)));
  if (idle.length) out.push(`Sans action depuis 2 semaines : ${idle.map(g => '« ' + g.title + ' »').join(', ')}. Les relancer, ou les mettre en pause, rendra tes bilans plus honnêtes.`);
  const late = S.goals.filter(g => g.status === 'active' && !stats(g).complete && stats(g).started && stats(g).gap < -stats(g).total * 0.02).length;
  if (late) out.push(`${late} ${plural(late, 'objectif est', 'objectifs sont')} en retard sur le rythme prévu.`);
  const rv = Object.entries(S.reviews).filter(([, r]) => r._rating);
  if (rv.length >= 2) {
    const avg = rv.reduce((x, [, r]) => x + r._rating, 0) / rv.length;
    out.push(`Tu as noté ${rv.length} semaines, avec une moyenne de ${num(avg)} sur 5.`);
    const act = k => countBetween(ev, k, addDays(k, 6));
    const good = rv.filter(([, r]) => r._rating >= 4).map(([k]) => act(k)), bad = rv.filter(([, r]) => r._rating <= 2).map(([k]) => act(k));
    if (good.length && bad.length) out.push(`Les semaines que tu notes 4 ou 5 comptent en moyenne ${num(good.reduce((x, y) => x + y, 0) / good.length)} actions, contre ${num(bad.reduce((x, y) => x + y, 0) / bad.length)} pour celles notées 1 ou 2.`);
  }
  if (S.tasks.length >= 3) { const d = S.tasks.filter(x => x.done).length; out.push(`Tâches terminées : ${d} sur ${S.tasks.length} (${Math.round(d / S.tasks.length * 100)} %).`); }
  return out;
}

/* ---------- vues ---------- */
function viewReview() {
  const subs = [['week', 'Semaine'], ['habits', 'Habitudes'], ['book', 'Livre et citations']];
  return `<header class="top"><h1 class="hello">Bilan</h1><p class="sub">Fais le point, repère tes habitudes et garde une trace.</p></header>
    <div class="seg">${subs.map(([k, l]) => `<button class="${ui.bsub === k ? 'on' : ''}" data-action="b-sub" data-k="${k}">${l}</button>`).join('')}</div>
    ${ui.bsub === 'habits' ? bHabits() : ui.bsub === 'book' ? bBook() : bWeek()}`;
}
function bWeek() {
  const wk = addDays(mondayOf(todayStr()), 7 * ui.week), end = addDays(wk, 6), prev = addDays(wk, -7);
  const act = weekActivity(wk), n = act.reduce((a, x) => a + x.n, 0), pn = weekActivity(prev).reduce((a, x) => a + x.n, 0);
  const r = S.reviews[wk] || {};
  const cmp = n === pn ? 'Autant que la semaine précédente.' : n > pn ? `${n - pn} de plus que la semaine précédente.` : `${pn - n} de moins que la semaine précédente.`;
  const past = Object.keys(S.reviews).filter(k => k !== wk && Object.entries(S.reviews[k]).some(([q, v]) => q[0] !== '_' ? v && v.trim() : v)).sort().reverse();
  return `<div class="card"><div class="wk-nav"><button class="ibtn" data-action="b-prev" aria-label="Semaine précédente">${ic('left', 20)}</button>
      <div style="text-align:center"><b>${ui.week === 0 ? 'Cette semaine' : 'Semaine du ' + shortFR(wk)}</b><div class="hint" style="margin:0">${shortFR(wk)} au ${shortFR(end)}</div></div>
      <button class="ibtn" data-action="b-next" aria-label="Semaine suivante" ${ui.week === 0 ? 'disabled' : ''}>${ic('right', 20)}</button></div>
    ${n ? `<p style="margin-top:14px"><b>${n} ${plural(n, 'action', 'actions')}</b> enregistrée${n > 1 ? 's' : ''}. ${cmp}</p>
      <div class="acts">${act.map(x => `<div class="act"><span>${esc(x.label)}</span><span class="hint" style="margin:0">${esc(x.text)}</span></div>`).join('')}</div>` : `<p class="hint" style="margin-top:14px">Aucune action enregistrée cette semaine.</p>`}</div>
    <div class="sec"><h2>Ma semaine</h2></div>
    <div class="seg" role="group" aria-label="Note de la semaine">${[1, 2, 3, 4, 5].map(v => `<button class="${r._rating === v ? 'on' : ''}" data-action="b-rate" data-v="${v}" data-wk="${wk}" aria-pressed="${r._rating === v}">${v}</button>`).join('')}</div><p class="hint" style="margin:-12px 0 18px">1 : semaine difficile · 5 : semaine excellente</p>
    ${S.questions.map((q, i) => `<div class="field"><label for="q${i}">${esc(q)}</label><textarea id="q${i}" data-rq="${i}" data-wk="${wk}">${esc(r[q] || '')}</textarea></div>`).join('')}
    ${S.questions.length ? '<p class="hint" id="rvSaved" role="status">Écris ta réponse dans chaque case : elle s\'enregistre toute seule.</p>' : '<p class="empty">Aucune question. Ajoute-en dans Réglages, « Questions du bilan ».</p>'}
    ${past.length ? `<div class="sec"><h2>Bilans précédents</h2></div>${past.map(k => { const rv = S.reviews[k]; return `<details class="past"><summary>Semaine du ${dateFR(k)}${rv._rating ? ` · ${rv._rating}/5` : ''}</summary>${Object.entries(rv).filter(([q, v]) => q[0] !== '_' && v && v.trim()).map(([q, v]) => `<p><b>${esc(q)}</b>${esc(v)}</p>`).join('')}</details>`; }).join('')}` : ''}`;
}
function bHabits() {
  const ev = events(), c = dayCounts(ev), st = streaks(c), t = todayStr();
  const start = addDays(mondayOf(t), -77);
  let cells = '';
  for (let col = 0; col < 12; col++) for (let row = 0; row < 7; row++) {
    const d = addDays(start, col * 7 + row), n = c[d] || 0;
    cells += d > t ? '<i class="hm f"></i>' : `<i class="hm" style="--o:${n ? Math.min(1, .25 + n * .2) : 0}" title="${dateFR(d)} : ${n}"></i>`;
  }
  const active30 = Object.keys(c).filter(d => d >= addDays(t, -29) && d <= t).length;
  const ins = insights();
  const habits = S.goals.filter(g => g.type === 'habit' && g.status !== 'archived');
  return `<div class="card"><div class="stats"><div><b>${st.cur}</b><span>série actuelle</span></div><div><b>${st.best}</b><span>meilleure série</span></div><div><b>${active30}</b><span>jours actifs / 30</span></div></div>
    <div class="heat" role="img" aria-label="Activité des 12 dernières semaines">${cells}</div>
    <p class="hint">12 dernières semaines, du lundi (haut) au dimanche (bas). Plus c'est clair, plus tu as agi ce jour-là.</p></div>
    <div class="sec"><h2>Ce que je remarque</h2></div>
    ${ins.length ? `<div class="card">${ins.map(x => `<p class="ins">${esc(x)}</p>`).join('')}</div>` : `<p class="empty" style="padding:24px 16px">Les conclusions apparaissent après quelques actions enregistrées. Continue de cocher tes habitudes et tes étapes.</p>`}
    ${habits.length ? `<div class="sec"><h2>Régularité des habitudes</h2></div>${habits.map(g => {
      const exp = g.times * 28 / PERIOD_DAYS[g.freq], got = g.log.filter(l => l.d >= addDays(t, -27)).length, p = Math.min(1, got / exp);
      return `<div class="card"><div class="card-title">${esc(g.title)}</div><div class="bar"><i style="width:${p * 100}%"></i></div>
        <div class="pace"><span>${got} ${plural(got, 'fois', 'fois')} sur 28 jours (rythme visé : ${num(exp)})</span><span>${Math.round(p * 100)} %</span></div></div>`; }).join('')}` : ''}`;
}
const bookReviews = () => Object.keys(S.reviews).sort().filter(k => Object.entries(S.reviews[k]).some(([q, v]) => q[0] !== '_' ? v && v.trim() : v));
const bookGoals = () => S.goals.filter(g => !(S.bookExclude || []).includes(g.id));
const bookOn = k => !(S.bookOff || []).includes(k);
const PROMPTS = { bPreface: ['Cette année, je veux…', 'Ce qui compte vraiment pour moi…', 'Si je relis ce livre dans un an…'], bEpilogue: ['Ce que je retiens de cette année…', 'Je suis fier de…', 'Pour la suite, je me promets…'] };
function bBook() {
  const y = new Date().getFullYear(), dayN = daysBetween(`${y}-01-01`, todayStr()) + 1, q = quoteAt(dayN + ui.qshift);
  const mine = S.quotes || [], goals = bookGoals(), wks = bookReviews().length, done = S.tasks.filter(t => t.done).length;
  const pages = (bookHTML().match(/class="chap/g) || []).length + 2;
  const tips = [];
  const noWhy = goals.filter(g => !g.why).length;
  if (!S.goals.length) tips.push("Crée ton premier objectif : c'est lui qui donne son premier chapitre au livre.");
  if (noWhy) tips.push(`${noWhy} ${plural(noWhy, "objectif n'a pas", "objectifs n'ont pas")} de « pourquoi ». Ajoute-le avec « Modifier » dans la fiche de l'objectif.`);
  if (!wks) tips.push('Remplis ton bilan de la semaine : tes réponses forment le journal du livre.');
  if (!(S.bookPreface || '').trim()) tips.push('Écris une préface : trois phrases suffisent.');
  if (!mine.length) tips.push('Ajoute une citation qui te parle : elle sera la première du livre.');
  const chk = (key, label, on, extra) => `<label class="opt"><input type="checkbox" data-bchange="${key}" ${extra || ''} ${on ? 'checked' : ''}><span>${label}</span></label>`;
  const prompts = id => `<div class="chips">${PROMPTS[id].map(t => `<button type="button" data-action="b-prompt" data-for="${id}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  return `<div class="card"><h3 class="bk-h">1. Ce que contient mon livre</h3>
      <p class="hint" style="margin:0 0 8px">Décoche ce que tu ne veux pas y voir.</p>
      ${S.goals.length ? S.goals.map(g => { const s = stats(g); return `<label class="opt"><input type="checkbox" data-bchange="goal" data-id="${g.id}" ${(S.bookExclude || []).includes(g.id) ? '' : 'checked'}><span>${esc(g.title)}<small>${s.complete ? 'Atteint' : Math.round(s.pct * 100) + ' %'}</small></span></label>`; }).join('') : '<p class="hint">Aucun objectif pour le moment.</p>'}
      <div style="height:8px"></div>
      <label class="opt"><input type="checkbox" data-bchange="sec" data-k="habits" ${bookOn('habits') ? 'checked' : ''}><span>Mes habitudes (conclusions)</span></label>
      <label class="opt"><input type="checkbox" data-bchange="sec" data-k="journal" ${bookOn('journal') ? 'checked' : ''}><span>Le journal de mes semaines<small>${wks} ${plural(wks, 'semaine', 'semaines')}</small></span></label>
      <label class="opt"><input type="checkbox" data-bchange="sec" data-k="tasks" ${bookOn('tasks') ? 'checked' : ''}><span>Mes tâches accomplies<small>${done}</small></span></label>
      <label class="opt"><input type="checkbox" data-bchange="quotes" ${S.bookQuotes === false ? '' : 'checked'}><span>Des citations au fil du livre</span></label></div>
    <div class="card"><h3 class="bk-h">2. Mes mots</h3>
      <div class="field"><label for="bTitle">Titre du livre</label><input type="text" id="bTitle" data-bchange="title" value="${esc(S.bookTitle || '')}" placeholder="Mon année ${y}"></div>
      <div class="field"><label for="bPreface">Ma préface (facultatif)</label>${prompts('bPreface')}<textarea id="bPreface" data-bchange="preface" placeholder="Pourquoi j'écris ce livre, ce que j'espère de cette année…">${esc(S.bookPreface || '')}</textarea></div>
      <div class="field" style="margin:0"><label for="bEpilogue">Mon mot de fin (facultatif)</label>${prompts('bEpilogue')}<textarea id="bEpilogue" data-bchange="epilogue" placeholder="Ce que je retiens, ce que je me promets pour la suite…">${esc(S.bookEpilogue || '')}</textarea></div></div>
    <div class="card"><h3 class="bk-h">3. Mise en forme</h3>
      <div class="field" style="margin:0"><label for="bFont">Style des pages</label><select id="bFont" data-bchange="font">
        <option value="serif" ${S.bookFont === 'sans' ? '' : 'selected'}>Classique (écriture de livre)</option><option value="sans" ${S.bookFont === 'sans' ? 'selected' : ''}>Moderne (écriture sobre)</option></select></div></div>
    ${tips.length ? `<div class="card"><h3 class="bk-h">Pour un livre plus riche</h3>${tips.map(x => `<p class="ins">${esc(x)}</p>`).join('')}</div>` : '<p class="hint" style="margin:0 0 12px">Ton livre est bien rempli.</p>'}
    <div class="card"><p style="margin:0 0 4px"><b>${goals.length}</b> ${plural(goals.length, 'chapitre', 'chapitres')} d'objectifs · <b>${wks}</b> ${plural(wks, 'semaine', 'semaines')} de journal · environ <b>${pages}</b> pages</p>
      <p class="hint" style="margin:0 0 14px">Le livre se met à jour à chaque ouverture.</p>
      <button class="btn primary" style="width:100%" data-action="b-book">Ouvrir mon livre</button></div>
    <div class="sec"><h2>Citation du jour</h2><button class="btn small" data-action="b-quote-next">Une autre</button></div>
    <div class="card"><p class="qd">« ${esc(q.text)} »</p>${q.by ? `<p class="hint" style="margin:8px 0 0">${esc(q.by)}</p>` : ''}</div>
    <div class="sec"><h2>Mes citations</h2><span class="hint" style="margin:0">${mine.length}</span></div>
    <form class="card" data-form="add-quote"><div class="field"><label for="qText">Ajouter une citation</label><textarea id="qText" name="text" style="min-height:70px" required></textarea></div>
      <div class="field"><label for="qBy">Auteur (facultatif)</label><input type="text" id="qBy" name="by"></div><button class="btn" style="width:100%">Ajouter</button></form>
    ${mine.map(x => `<div class="card"><p>« ${esc(x.text)} »</p>${x.by ? `<p class="hint" style="margin:6px 0 0">${esc(x.by)}</p>` : ''}
      <div class="actions"><button class="btn small danger" data-action="b-quote-del" data-id="${x.id}">Supprimer</button></div></div>`).join('')}
    <p class="hint">${mine.length ? "Tes citations passent en premier, sur l'accueil et dans le livre." : `Tes citations passeront en premier sur l'accueil et dans le livre. Il y en a déjà ${BUILTIN_QUOTES.length} de prêtes.`}</p>`;
}

/* ---------- le livre ---------- */
function bookHTML() {
  const y = new Date().getFullYear(), e = esc, title = S.bookTitle || `Mon année ${y}`, withQ = S.bookQuotes !== false;
  let qi = (S.quotes || []).length ? 0 : 3;
  const quote = () => { if (!withQ) return ''; const x = quoteAt(qi++); return `<blockquote><p>« ${e(x.text)} »</p>${x.by ? `<cite>${e(x.by)}</cite>` : ''}</blockquote>`; };
  const month = ds => parse(ds + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const para = t => e(t.trim()).replace(/\n/g, '<br>');
  const goals = bookGoals(), toc = [];
  const sec = (id, label, html, cls) => { toc.push([id, label]); return html; };
  const chapter = (g, i) => {
    const s = stats(g), c = cat(g.cat), id = 'c' + i;
    let body = '';
    const by = {}; const addTo = (d, v) => { const k = d.slice(0, 7); by[k] = (by[k] || 0) + v; };
    if (g.type === 'number') { g.log.forEach(l => addTo(l.d, l.v)); body = `<p class="big">${num(s.done)} <small>sur ${num(s.total)} ${e(g.unit)}</small></p>`; }
    else if (g.type === 'habit') { g.log.forEach(l => addTo(l.d, 1)); body = `<p class="big">${s.done} <small>fois sur ${s.total} visées</small></p>`; }
    else if (g.type === 'steps') body = `<ul class="steps">${g.steps.map(x => `<li class="${x.done ? 'ok' : ''}">${x.done ? '✓' : '○'} ${e(x.text)}${x.doneAt ? ` <small>(${dateFR(x.doneAt)})</small>` : ''}</li>`).join('')}</ul>`;
    else body = `<p class="big">${g.done ? 'Accompli' + (g.doneAt ? ` <small>le ${dateFR(g.doneAt)}</small>` : '') : 'Pas encore accompli'}</p>`;
    const months = Object.keys(by).sort();
    toc.push([id, g.title]);
    return `<section class="chap" id="${id}"><p class="kicker">Chapitre ${i + 1}${c ? ' · ' + e(c.name) : ''}</p><h2>${e(g.title)}</h2>
      <p class="status">${s.complete ? 'Objectif atteint' : Math.round(s.pct * 100) + ' % accompli'}${g.status === 'paused' ? ' (en pause)' : g.status === 'archived' ? ' (archivé)' : ''} · du ${dateFR(g.start)} au ${dateFR(g.end)}</p>
      <div class="bar"><i style="width:${s.pct * 100}%"></i></div>
      ${g.why ? `<h3>Pourquoi cet objectif</h3><p>${para(g.why)}</p>` : ''}${body}
      ${months.length ? `<h3>Mois par mois</h3><table>${months.map(m => `<tr><td>${month(m)}</td><td>${num(by[m])}${g.type === 'number' ? ' ' + e(unitN(g.unit, by[m])) : ' fois'}</td></tr>`).join('')}</table>` : ''}
      ${g.reward ? `<p class="reward">Ma récompense : ${e(g.reward)}</p>` : ''}${quote()}</section>`;
  };
  const pre = (S.bookPreface || '').trim(), epi = (S.bookEpilogue || '').trim();
  const prefaceHTML = pre ? (toc.push(['pre', 'Préface']), `<section class="chap" id="pre"><p class="kicker">Avant de commencer</p><h2>Préface</h2><p>${para(pre)}</p></section>`) : '';
  const nDone = goals.filter(isComplete).length;
  const intro = `<div class="part"><h2>Mes objectifs</h2><p>${goals.length ? `${goals.length} ${plural(goals.length, 'objectif', 'objectifs')} : ${nDone} atteint${nDone > 1 ? 's' : ''}.` : "Aucun objectif n'a encore été enregistré."}</p></div>`;
  const chapters = goals.map(chapter).join('');
  const ins = insights();
  const habitsHTML = bookOn('habits') ? (toc.push(['hab', 'Mes habitudes']), `<section class="chap" id="hab"><p class="kicker">Ce que j'ai appris</p><h2>Mes habitudes</h2>
    ${ins.length ? `<ul class="l">${ins.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : '<p>Pas encore assez de données pour tirer des conclusions.</p>'}${quote()}</section>`) : '';
  const reviews = bookReviews();
  const journalHTML = bookOn('journal') && reviews.length ? (toc.push(['jou', 'Mes semaines']), `<section class="chap" id="jou"><p class="kicker">Journal</p><h2>Mes semaines</h2>${reviews.map(k => { const r = S.reviews[k]; return `<div class="week"><h4>Semaine du ${dateFR(k)}${r._rating ? ' · ' + r._rating + '/5' : ''}</h4>${Object.entries(r).filter(([q, v]) => q[0] !== '_' && v && v.trim()).map(([q, v]) => `<p><b>${e(q)}</b>${para(v)}</p>`).join('')}</div>`; }).join('')}${quote()}</section>`) : '';
  const doneTasks = S.tasks.filter(t => t.done).sort((a, b) => (a.doneAt || '').localeCompare(b.doneAt || ''));
  const tasksHTML = bookOn('tasks') && doneTasks.length ? (toc.push(['tas', 'Tâches accomplies']), `<section class="chap" id="tas"><p class="kicker">Au quotidien</p><h2>Tâches accomplies</h2><p>${doneTasks.length} ${plural(doneTasks.length, 'tâche terminée', 'tâches terminées')}.</p><ul class="l">${doneTasks.slice(-40).map(t => `<li>${e(t.title)}${t.doneAt ? ` <small>(${dateFR(t.doneAt)})</small>` : ''}</li>`).join('')}</ul></section>`) : '';
  const epilogueHTML = epi ? (toc.push(['epi', 'Mot de fin']), `<section class="chap" id="epi"><p class="kicker">Pour conclure</p><h2>Mot de fin</h2><p>${para(epi)}</p></section>`) : '';
  const tocHTML = `<section class="chap" id="som"><h2>Sommaire</h2><ol class="toc">${toc.map(([id, l]) => `<li><a href="#${id}">${e(l)}</a></li>`).join('')}</ol></section>`;
  const font = S.bookFont === 'sans' ? "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" : "Georgia,'Times New Roman',serif";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><style>
    @page{margin:18mm}*{box-sizing:border-box}
    body{font-family:${font};color:#161616;background:#fff;max-width:680px;margin:0 auto;padding:0 22px;line-height:1.65;font-size:17px}
    a{color:inherit}
    .cover{min-height:92vh;display:flex;flex-direction:column;justify-content:center;text-align:center;page-break-after:always}
    .cover h1{font-size:44px;line-height:1.15;margin:0 0 18px;font-weight:700}.cover p{margin:4px 0;color:#555}
    section,.part{padding:36px 0;page-break-inside:avoid}.chap{page-break-before:always}
    h2{font-size:28px;margin:6px 0 4px}h3{font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:#666;margin:24px 0 6px;font-family:system-ui,sans-serif}
    .kicker{font-family:system-ui,sans-serif;font-size:13px;text-transform:uppercase;letter-spacing:.1em;color:#777;margin:0}
    .status{color:#555;margin:0 0 12px}.bar{height:6px;background:#e6e6e6;border-radius:9px;overflow:hidden;margin-bottom:8px}.bar i{display:block;height:100%;background:#161616}
    .big{font-size:34px;margin:14px 0 4px}.big small{font-size:16px;color:#666}
    table{width:100%;border-collapse:collapse}td{padding:4px 0;color:#333}td:last-child{text-align:right}
    .steps{list-style:none;padding:0}.steps li{padding:3px 0;color:#777}.steps li.ok{color:#161616}
    .reward{font-style:italic;margin-top:18px}
    blockquote{margin:36px 0 0;padding:0 0 0 18px;border-left:3px solid #161616;font-size:19px}blockquote p{margin:0}cite{display:block;margin-top:6px;font-size:15px;color:#666;font-style:normal}
    .week{margin:0 0 26px}.week h4{margin:0 0 4px;font-size:18px}.week p{margin:4px 0}.week b{display:block;font-size:14px;font-family:system-ui,sans-serif;color:#666;font-weight:600}
    ul.l{padding-left:20px}ul.l li{margin:8px 0}
    .toc{padding-left:22px}.toc li{margin:8px 0;font-size:18px}.toc a{text-decoration:none}
    .end{text-align:center;padding:80px 0}
  </style></head><body>
  <div class="cover"><p class="kicker">Livre de l'année</p><h1>${e(title)}</h1>${S.name ? `<p>par ${e(S.name)}</p>` : ''}<p>${y}</p><p style="margin-top:40px;font-size:14px">Généré le ${parse(todayStr()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>${quote()}</div>
  ${tocHTML}${prefaceHTML}${intro}${chapters}${habitsHTML}${journalHTML}${tasksHTML}${epilogueHTML}
  <div class="end">${quote() || '<p>Fin du livre.</p>'}<p style="margin-top:40px;color:#777">À suivre…</p></div></body></html>`;
}
function openBook() {
  let dlg = document.getElementById('bookDlg');
  if (!dlg) {
    document.body.insertAdjacentHTML('beforeend', `<dialog id="bookDlg"><div class="book-bar"><button class="btn small" data-action="b-book-close">Fermer</button>
      <span style="flex:1"></span><button class="btn small" data-action="b-book-dl">Télécharger</button><button class="btn small primary" data-action="b-book-print">Imprimer / PDF</button></div>
      <iframe id="bookFrame" title="Mon livre"></iframe></dialog>`);
    dlg = document.getElementById('bookDlg');
  }
  document.getElementById('bookFrame').srcdoc = bookHTML();
  if (!dlg.open) dlg.showModal();
}

/* ---------- événements du bilan ---------- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-action^="b-"]'); if (!b) return;
  const a = b.dataset.action;
  if (a === 'b-sub') { ui.bsub = b.dataset.k; render(); }
  else if (a === 'b-prev') { ui.week--; render(); }
  else if (a === 'b-next') { ui.week = Math.min(0, ui.week + 1); render(); }
  else if (a === 'b-rate') { const r = (S.reviews[b.dataset.wk] = S.reviews[b.dataset.wk] || {}); r._rating = r._rating === +b.dataset.v ? undefined : +b.dataset.v; save(); render(); }
  else if (a === 'b-quote-next') { ui.qshift++; render(); }
  else if (a === 'b-quote-del') { S.quotes = (S.quotes || []).filter(x => x.id !== b.dataset.id); save(); render(); }
  else if (a === 'b-prompt') {
    const ta = document.getElementById(b.dataset.for); ta.value += (ta.value && !ta.value.endsWith('\n') ? '\n' : '') + b.dataset.t + ' ';
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  else if (a === 'b-book') openBook();
  else if (a === 'b-book-close') document.getElementById('bookDlg').close();
  else if (a === 'b-book-print') { const w = document.getElementById('bookFrame').contentWindow; w.focus(); w.print(); }
  else if (a === 'b-book-dl') {
    const blob = new Blob([bookHTML()], { type: 'text/html' }), l = document.createElement('a');
    l.href = URL.createObjectURL(blob); l.download = `livre-${new Date().getFullYear()}.html`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000);
  }
});
document.addEventListener('submit', ev => {
  const f = ev.target.closest('[data-form="add-quote"]'); if (!f) return;
  const d = Object.fromEntries(new FormData(f)), text = (d.text || '').trim();
  if (text) { (S.quotes = S.quotes || []).unshift({ id: uid(), text, by: (d.by || '').trim() }); save(); render(); toast('Citation ajoutée'); }
});
document.addEventListener('change', ev => {
  const t = ev.target, k = t.dataset.bchange; if (!k) return;
  if (k === 'title') S.bookTitle = t.value.trim();
  if (k === 'quotes') S.bookQuotes = t.checked;
  if (k === 'goal') { const x = new Set(S.bookExclude || []); t.checked ? x.delete(t.dataset.id) : x.add(t.dataset.id); S.bookExclude = [...x]; save(); render(); return; }
  if (k === 'sec') { const x = new Set(S.bookOff || []); t.checked ? x.delete(t.dataset.k) : x.add(t.dataset.k); S.bookOff = [...x]; save(); render(); return; }
  if (k === 'font') S.bookFont = t.value;
  if (k === 'preface') S.bookPreface = t.value;
  if (k === 'epilogue') S.bookEpilogue = t.value;
  save();
});
document.addEventListener('input', ev => {
  const bk = ev.target.dataset.bchange;
  if (bk === 'preface') { S.bookPreface = ev.target.value; save(); return; }
  if (bk === 'epilogue') { S.bookEpilogue = ev.target.value; save(); return; }
  const i = ev.target.dataset.rq; if (i === undefined) return;
  const wk = ev.target.dataset.wk, r = (S.reviews[wk] = S.reviews[wk] || {});
  r[S.questions[+i]] = ev.target.value; save();
  const m = document.getElementById('rvSaved'); if (m) m.textContent = 'Enregistré à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '.';
});
