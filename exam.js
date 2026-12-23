// Пробен изпит: #/u/exam настройка или текущ изпит, #/u/result последен резултат.
// Въпрос: {t: вид, s: раздел, u: урок, key, …}. Всичко е чист JSON, за да се продължи след презареждане.
const EX_PTS = { ask: 1, circ: 2, state: 2, wave: 2, fill: 2, order: 2, say: 3 };
const EX_NAME = { ask: 'Избор на отговор', circ: 'Изходи на схема', state: 'Следващо състояние', wave: 'Времедиаграма', fill: 'Попълни таблицата', order: 'Подреди', say: 'Отговор със свои думи' };
// Задачи, които зависят от текста около тях в урока и не се разбират сами.
const EX_SKIP = ['Същият тригер.', 'По добавката горе', 'Кое правило позволи', 'Коя логическа функция е това', 'Защо този брояч все още', 'Същото, но с', 'Кое би станало след 1001', 'Групата от ’193', 'Защо изходът на делителя', 'В блока X', 'Числата се различават само', 'Защо тригерът се преобръща и при', 'Какъв бит влиза', 'Попълни колоната D', 'Изведи на лист JK'];
const EX_COMB = '3.3 3.4 3.5 3.7 3.8 3.9 3.13 3.15 3.16 3.17 3.18 3.20 3.21а 3.21б 3.23 3.24 3.28 3.29 3.30 3.31 3.34 3.35 3.37 3.38 3.39 3.40'.split(' ');
const EX_WAVE = [['rise', 't9', 'D-тригер по **нарастващ фронт**'], ['latch', 't9', 'Разрешаван D-тригер (**по ниво**): докато C=1, Q следва D'], ['jk', 't8', 'JK-тригер по **нарастващ фронт**'], ['t', 't11', 'T-тригер по **нарастващ фронт**'], ['rise', 'r1', 'Един разред на регистър с D-тригери по **нарастващ фронт**'], ['latch', 'r1', 'Един разред на **прозрачен фиксатор**: докато C=1, Q следва D']];
const exPick = a => a[Math.random() * a.length | 0], exText = b => b.ask || b.say || b.q || '';
const exLesson = id => LESSONS.find(l => l.id === id), exBlock = q => unitById[q.u].b[q.k];
const exUnit = id => UNITS.find(u => u.b.some(b => b.sim === id || typeof b === 'string' && b.includes(`[[${id}]]`)));
const exBank = () => {
  const out = [], add = (t, u, key, x) => out.push({ t, u: u.id, s: u.c.id, key, ...x });
  for (const u of UNITS) u.b.forEach((b, k) => { const t = ['ask', 'fill', 'order', 'say'].find(x => b[x]); if (t && !EX_SKIP.some(s => exText(b).startsWith(s))) add(t, u, `${u.id}/a${k}`, { k }); });
  for (const id of EX_COMB) { const u = exUnit(id); if (u) add('circ', u, 'c' + id, { id }); }
  for (const l of LESSONS) if (l.states && l.states.nets.length > 1 && l.states.nets.length < 6) { const u = exUnit(l.id); if (u) add('state', u, 's' + l.id, { id: l.id }); }
  EX_WAVE.forEach(([kind, u], i) => add('wave', unitById[u], 'w' + kind, { i }));
  return out;
};
const exWave = kind => { for (;;) { // входовете се сменят само далеч от фронтовете на C
  let C = '', b = 0; while (C.length < 20) { C += String(b).repeat(2 + (Math.random() * 2 | 0)); b = 1 - b; } C = C.slice(0, 20); if (C[19] !== C[18]) C = C.slice(0, 19) + C[18];
  const w = { kind }; for (const n of { jk: ['J', 'K'], t: ['T'] }[kind] || ['D']) { let v = Math.random() * 2 | 0; w[n] = [...C].map((c, i) => { if (i && c === C[i - 1] && Math.random() < .45) v = 1 - v; return v; }).join(''); } w.C = C;
  const q = waveQ(w), ch = q.filter((x, i) => i && x !== q[i - 1]).length; if (ch >= 2 && (kind !== 'latch' || ch >= 3)) return w; } };
const exDoc = id => mkDoc(CIRC[id].c, CIRC[id].init), exParts = (d, t) => Object.values(d.parts).filter(p => p.t === t);
const exPulse = (e, d) => { const c = Object.values(d.parts).find(p => p.clk), b = c.v || 0; e.set({ [c.id]: 1 - b }); e.settle(); e.set({ [c.id]: b }); e.settle(); };
function exFill(q) { // избира конкретните стойности на въпроса
  q = { ...q };
  if (q.t === 'ask' || q.t === 'order') { const n = (exBlock(q).opts || exBlock(q).order).length; q.o = shuffle(range(n)); if (q.t === 'order' && q.o.every((x, i) => x === i)) q.o.reverse(); }
  if (q.t === 'wave') q.w = exWave(EX_WAVE[q.i][0]);
  if (q.t === 'circ') { const d = exDoc(q.id), e = new Engine(d), ins = exParts(d, 'IN'), outs = exParts(d, 'OUT').map(p => p.id), by = {}; let z = false;
    for (let k = 0; k < 24; k++) { const v = Object.fromEntries(ins.map(p => [p.id, Math.random() * 2 | 0])); e.set(v); if (!e.settle()) continue; const r = outs.map(x => e.val(x)); if (r.includes(2)) continue; z ||= r.includes(3); (by[r.join('')] ||= []).push([v, r]); }
    const [v, r] = exPick(by[exPick(Object.keys(by))]), ones = r.filter(x => x === 1).length, rare = ones * 2 <= r.length ? 1 : 0;
    q.inp = v; q.z = z; q.outs = outs.length < 6 ? outs : (() => { const x = shuffle(range(outs.length)).sort((a, b) => (r[b] === rare) - (r[a] === rare)), hit = x.filter(i => r[i] === rare).slice(0, 2); return [...hit, ...x.filter(i => !hit.includes(i)).reverse()].slice(0, 4).sort((a, b) => a - b).map(i => outs[i]); })(); }
  if (q.t === 'state') { const rows = stateTable(exLesson(q.id), exDoc(q.id)).map(r => r.join('')), next = {}; rows.forEach((r, i) => { if (i < rows.length - 1) (next[r] ||= new Set()).add(rows[i + 1]); });
    const n = 1 + (Math.random() * 3 | 0), good = range(rows.length - n).filter(i => range(n).every(j => next[rows[i + j]].size === 1)); q.from = exPick(good); q.n = n; }
  return q;
}
const exEngine = (q, end) => { const d = exDoc(q.id), e = new Engine(d); e.settle(); if (q.t === 'circ') { e.set(q.inp); e.settle(); } else for (let k = 0; k < q.from + (end ? q.n : 0); k++) exPulse(e, d); return [d, e]; };
const exNets = q => q.t === 'circ' ? q.outs : [...exLesson(q.id).states.nets].reverse();
function exRight(q) { // верният отговор, в същия вид като дадения
  if (q.t === 'ask') return exBlock(q).a; if (q.t === 'order') return range(exBlock(q).order.length); if (q.t === 'fill') return exBlock(q).fill.rows.map(r => r.at(-1)); if (q.t === 'wave') return waveQ(q.w);
  if (q.t === 'say') return { text: '', ok: range(exBlock(q).key.length) }; const [, e] = exEngine(q, true); return exNets(q).map(n => e.val(n));
}
const exBlank = q => ({ ask: null, order: [], say: { text: '', ok: [] }, wave: q.w && { me: Array(q.w.C.length).fill(0), on: false } })[q.t] ?? (q.t === 'ask' ? null : exRight(q).map(() => null));
const exHas = (q, a) => q.t === 'ask' ? a !== null : q.t === 'say' ? !!a.text.trim() : q.t === 'wave' ? a.on : q.t === 'order' ? a.length === exBlock(q).order.length : !a.includes(null);
function exScore(q, a) { // 0…1; малка грешка в отговор от много части дава половината точки
  if (q.t === 'say') return a.ok.length / exBlock(q).key.length; const r = exRight(q); if (q.t === 'ask') return +(a === r); if (!exHas(q, a)) return 0;
  const g = q.t === 'wave' ? a.me : a, w = r.filter((x, i) => x !== g[i]).length; return !w ? 1 : w / r.length <= (q.t === 'order' ? .4 : .25) ? .5 : 0;
}
const EX_MIX = [['ask'], ['circ', 'state'], ['wave', 'state', 'circ'], ['ask'], ['say'], ['ask'], ['fill', 'order'], ['circ', 'state'], ['ask'], ['state', 'wave', 'circ']];
function exMake({ secs, n, say }) {
  const seen = store.get('examSeen', {}), bank = exBank().filter(q => secs.includes(q.s) && (say || q.t !== 'say')), used = new Set(), per = {}, out = [];
  for (let k = 0; out.length < n; k++) {
    const free = bank.filter(q => !used.has(q.key)); if (!free.length) break; const want = EX_MIX[k % 10]; let c = free.filter(q => want.includes(q.t)); if (!c.length) c = free.filter(q => q.t !== 'say'); if (!c.length) c = free;
    const f = c.map(q => [(per[q.s] || 0) + (per['#' + q.t] || 0) * .7 + (seen[q.key] || 0) * .7 + Math.random() * .6, q]).sort((a, b) => a[0] - b[0])[0][1]; used.add(f.key); for (const x of [f.s, '#' + f.t]) per[x] = (per[x] || 0) + 1; out.push(exFill(f)); }
  return [...shuffle(out.filter(q => q.t !== 'say')), ...out.filter(q => q.t === 'say')];
}
const exTotal = st => { const p = st.q.map((q, i) => exScore(q, st.a[i]) * EX_PTS[q.t]), m = st.q.reduce((s, q) => s + EX_PTS[q.t], 0); return { p, got: p.reduce((a, b) => a + b, 0), max: m, pct: Math.round(p.reduce((a, b) => a + b, 0) / m * 100) }; };
const exGrade = p => { const g = p < 50 ? 2 : 3 + (p - 50) / 50 * 3; return `${['Слаб', 'Среден', 'Добър', 'Много добър', 'Отличен'][Math.min(4, Math.round(g) - 2)]} ${g.toFixed(2).replace('.', ',')}`; };
const exDate = t => new Date(t).toLocaleDateString('bg-BG', { day: 'numeric', month: 'long' }), exNum = x => String(Math.round(x * 10) / 10).replace('.', ',');

// --- настройка ---
function examPage() {
  const st = store.get('exam'); if (st) { if (st.end && Date.now() > st.end) { exFinish(st); return 'Резултат от изпита'; } examRun(st); return 'Пробен изпит'; }
  const cfg = { secs: LEARN.map(c => c.id), n: 20, min: 40, say: true, ...store.get('examCfg', {}) }, bank = exBank(), hist = store.get('exams', []);
  main.className = 'learn cardsp exam'; main.innerHTML = `<article><p class="where"><a href="#/u">← Всички уроци</a></p><h1>Пробен изпит</h1><p class="lead">Избираш темите и времето. Отговорите се показват чак след предаването, заедно с това, което да повториш.</p>
  <form><fieldset><legend>Теми</legend>${[...new Set(LEARN.map(c => c.ch))].map(ch => `<div class="exch"><label class="chk"><input type="checkbox" data-ch="${ch}"><b>${html(BOOK[ch - 1][0])}</b></label>${LEARN.filter(c => c.ch === ch).map(c => `<label class="chk"><input type="checkbox" name="s" value="${c.id}"${cfg.secs.includes(c.id) ? ' checked' : ''}><span>${c.sec} ${html(c.title)}</span></label>`).join('')}</div>`).join('')}</fieldset>
  <div class="exrow"><label>Въпроси <select name="n">${[10, 20, 30].map(n => `<option${n === cfg.n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Време <select name="min">${[[20, '20 минути'], [40, '40 минути'], [60, '60 минути'], [90, '90 минути'], [0, 'без ограничение']].map(([v, t]) => `<option value="${v}"${v === cfg.min ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <label class="chk"><input type="checkbox" name="say"${cfg.say ? ' checked' : ''}><span>С въпроси за отговор със свои думи. Тях ги оценяваш сам(а) по образец.</span></label><p class="hint" role="status"></p><button class="b pri">Започни изпита</button></form>
  ${hist.length ? `<h2>Досегашни изпити</h2><table class="tt big exh"><thead><tr><th>Дата</th><th>Въпроси</th><th>Резултат</th><th>Оценка</th></tr></thead><tbody>${[...hist].reverse().map(h => `<tr><td>${exDate(h.d)}</td><td>${h.n}</td><td>${h.pct}%</td><td>${exGrade(h.pct)}</td></tr>`).join('')}</tbody></table>${store.get('examLast') ? '<p><a href="#/u/result">Виж последния резултат</a></p>' : ''}` : ''}</article>`;
  const f = $('form', main), secs = () => $$('[name=s]:checked', f).map(x => x.value), upd = () => { $$('[data-ch]', f).forEach(c => { const a = $$('[name=s]', c.closest('.exch')), k = a.filter(x => x.checked).length; c.checked = k === a.length; c.indeterminate = k > 0 && k < a.length; });
    const s = secs(), k = new Set(bank.filter(q => s.includes(q.s) && (f.say.checked || q.t !== 'say')).map(q => q.key)).size; $('.hint', f).textContent = !s.length ? 'Избери поне една тема.' : k < +f.n.value ? `За избраните теми има само ${k} въпроса.` : ''; $('.pri', f).disabled = !s.length; };
  f.onchange = e => { const c = e.target.dataset.ch; if (c) $$('[name=s]', e.target.closest('.exch')).forEach(x => { x.checked = e.target.checked; }); upd(); };
  f.onsubmit = e => { e.preventDefault(); const c = { secs: secs(), n: +f.n.value, min: +f.min.value, say: f.say.checked }; if (!c.secs.length) return; store.set('examCfg', c); const q = exMake(c), t = Date.now(), s = { q, a: q.map(exBlank), at: 0, flag: [], start: t, end: c.min ? t + c.min * 6e4 : 0 };
    const seen = store.get('examSeen', {}); q.forEach(x => { seen[x.key] = (seen[x.key] || 0) + 1; }); store.set('examSeen', seen); store.set('exam', s); examRun(s); scrollTo(0, 0); };
  upd(); return 'Пробен изпит';
}

// --- един въпрос; edit=false показва отговора и верния ---
function exFigure(host, q, end) { // преди отговора се виждат само стойностите на входовете
  const [d, e] = exEngine(q, end), box = document.createElement('div'); box.className = 'exfig'; box.innerHTML = '<div class="canvas"></div><button type="button" class="b exbig">Увеличи чертежа</button>'; host.append(box);
  const s = new Schematic($('.canvas', box), { style: store.get('style', 'book') }); s.draw(d, exLesson(q.id).tags || []); s.svg.style.minWidth = Math.min(s.full[2] * .62, 900) + 'px'; s.svg.querySelectorAll('[tabindex]').forEach(x => x.removeAttribute('tabindex'));
  if (end) s.sync(e); else { for (const p of exParts(d, 'IN')) { const v = e.val(p.id), g = s.parts[p.id]; g.classList.add('v' + v); $('.iov', g).textContent = v; s.net(p.id + '.Y', v); } s.svg.querySelectorAll('.t-OUT .iov, .hex').forEach(x => { x.textContent = '?'; }); }
  const b = $('.exbig', box), big = on => { box.classList.toggle('big', on); b.textContent = on ? 'Затвори' : 'Увеличи чертежа'; }; b.onclick = () => big(!box.classList.contains('big')); box.onkeydown = e => { if (e.key === 'Escape') big(false); };
}
const exLine = (d, q) => { const [doc, e] = exEngine(q), a = exParts(doc, 'IN').filter(p => !p.clk); return a.length && a.length < 13 ? `<p class="exin">Входове: ${a.map(p => `<span>${html(nameOf(p))} = ${e.val(p.id)}</span>`).join(' ')}</p>` : ''; };
const exLabel = (q, n) => { const d = CIRC[q.id]._d ||= exDoc(q.id); return html(d.parts[n] ? nameOf(d.parts[n]) : pretty(refName(n))); };
function exQuestion(host, q, a, save, edit) {
  const b = q.k !== undefined ? exBlock(q) : null, right = edit ? [] : exRight(q), mark = (x, r) => edit ? '' : x === r ? ' yes' : ' no', q1 = t => `<p class="q">${md(t)}</p>`;
  if (q.t === 'ask') { const draw = () => { host.innerHTML = q1(b.ask) + `<div class="opts">${q.o.map(i => `<button data-o="${i}"${edit ? ` aria-pressed="${a === i}"` : ' disabled'} class="${edit ? a === i ? 'sel' : '' : i === right ? 'yes' : a === i ? 'no' : ''}">${md(b.opts[i])}</button>`).join('')}</div>`; }; draw(); if (edit) host.onclick = e => { const x = e.target.closest('[data-o]'); if (!x) return; a = +x.dataset.o; save(a); draw(); $(`[data-o="${a}"]`, host).focus(); }; }
  else if (q.t === 'order') { const n = b.order.length, draw = () => { host.innerHTML = q1(b.q) + (edit ? `<p class="hint">Натискай стъпките по ред. Натисни подредена стъпка, за да я върнеш.</p>` : '<h4>Твоят ред</h4>') + `<ol class="slots">${a.map((i, k) => `<li>${edit ? `<button class="lnk" data-x="${k}">${md(b.order[i])}</button>` : `<span class="exm${mark(i, k)}">${md(b.order[i])}</span>`}</li>`).join('')}</ol>` + (edit ? `<div class="opts">${q.o.filter(i => !a.includes(i)).map(i => `<button data-o="${i}">${md(b.order[i])}</button>`).join('')}</div>` : a.length === n && a.every((x, i) => x === i) ? '' : `<h4>Верният ред</h4><ol class="slots">${b.order.map(x => `<li>${md(x)}</li>`).join('')}</ol>`); }; draw();
    if (edit) host.onclick = e => { const o = e.target.closest('[data-o]'), x = e.target.closest('[data-x]'); if (o) a = [...a, +o.dataset.o]; else if (x) a = a.filter((_, k) => k !== +x.dataset.x); else return; save(a); draw(); ($('[data-o]', host) || $('[data-x]', host))?.focus(); }; }
  else if (q.t === 'fill') { const { head, rows } = b.fill, m = head.length - 1; host.innerHTML = q1(b.q.replace(/ Натискай клетките\./, '')) + `<div class="tw"><table class="tt big"><thead><tr>${head.map(h => `<th>${md(h)}</th>`).join('')}${edit ? '' : '<th>Вярно</th>'}</tr></thead><tbody>${rows.map((r, i) => `<tr>${r.slice(0, m).map(x => `<td>${md(String(x))}</td>`).join('')}<td><button class="cell${mark(a[i], right[i])}" data-r="${i}"${edit ? '' : ' disabled'} aria-label="Ред ${i + 1}">${a[i] ?? '?'}</button></td>${edit ? '' : `<td>${right[i]}</td>`}</tr>`).join('')}</tbody></table></div>`;
    if (edit) host.onclick = e => { const x = e.target.closest('[data-r]'); if (!x) return; const i = +x.dataset.r; a[i] = a[i] === null ? 1 : 1 - a[i]; x.textContent = a[i]; save(a); }; }
  else if (q.t === 'wave') { host.innerHTML = q1(`${EX_WAVE[q.i][2]}. Начертай Q. Началното състояние е Q=0.`) + (edit ? '<p class="hint">Натискай или плъзгай по реда Q, за да го вдигаш и сваляш.</p>' : '') + '<div class="wv"></div>' + (edit ? `<label class="chk"><input type="checkbox"${a.on ? ' checked' : ''}><span>Това е отговорът ми</span></label>` : exScore(q, a) === 1 ? '' : '<p class="hint">Пунктирът е верният ход. Оцветени са интервалите с грешка.</p>');
    const c = $('input', host), ui = waveUI($('.wv', host), q.w, a.me, edit ? () => { a.on = true; c.checked = true; save(a); } : null); ui.draw(!edit); if (c) c.onchange = () => { a.on = c.checked; save(a); }; }
  else if (q.t === 'say') { host.innerHTML = q1(b.say) + (edit ? `<textarea rows="9" aria-label="Твоят отговор" placeholder="Пиши като на изпита">${esc(a.text)}</textarea>` : `<p class="extext">${a.text.trim() ? esc(a.text) : 'Не е отговорено.'}</p><p>Отметни това, което си написал(а):</p>${b.key.map((k, i) => `<label class="chk"><input type="checkbox" data-k="${i}"${a.ok.includes(i) ? ' checked' : ''}><span>${md(k)}</span></label>`).join('')}`);
    if (edit) $('textarea', host).oninput = e => { a.text = e.target.value; save(a); }; else host.onchange = () => { a.ok = $$('[data-k]:checked', host).map(x => +x.dataset.k); save(a); }; }
  else { const nets = exNets(q), l = exLesson(q.id), from = q.t === 'state' && (() => { const [, e] = exEngine(q); return nets.map(n => e.val(n)); })(), name = n => exLabel(q, n), z = q.z ? [0, 1, 3] : [0, 1];
    host.innerHTML = q1(q.t === 'circ' ? 'Схемата е установена при показаните входове. Какво е на изходите?' : `Схемата е в състоянието по-долу. Какво ще е състоянието след ${q.n === 1 ? 'един тактов импулс' : `${q.n} тактови импулса`}?`) + exLine(l, q) + (from ? `<p class="exin">Сега: ${nets.map((n, i) => `<span>${name(n)} = ${from[i]}</span>`).join(' ')}</p>` : '') + '<div class="exf"></div>'
      + `<div class="ask">${nets.map((n, i) => edit ? `<fieldset><legend>${name(n)}</legend>${z.map(v => `<label><input type="radio" name="x${i}" value="${v}" aria-label="${v === 3 ? 'Z' : v}"${a[i] === v ? ' checked' : ''}><span>${'01XZ'[v]}</span></label>`).join('')}</fieldset>` : `<div class="exo${mark(a[i], right[i])}">${name(n)}<b>${a[i] === null ? '–' : '01XZ'[a[i]]}</b>${a[i] === right[i] ? '' : `<small>вярно: ${'01XZ'[right[i]]}</small>`}</div>`).join('')}</div>`;
    exFigure($('.exf', host), q, !edit); if (edit) host.onchange = e => { const x = e.target; if (!x.name) return; a[+x.name.slice(1)] = +x.value; save(a); };
    if (!edit) host.insertAdjacentHTML('beforeend', `<p>${q.t === 'state' ? `Ходът е ${range(q.n + 1).map(k => { const [, e] = exEngine({ ...q, n: k }, true); return nets.map(n => e.val(n)).join(''); }).join(' → ')}. ` : 'Чертежът показва верните сигнали. '}<a href="#/s/${q.id}">Отвори ${html(l.title)}</a></p>`); }
  if (!edit && b?.why) host.insertAdjacentHTML('beforeend', `<p class="exwhy">${md(b.why)}</p>`);
}

// --- изпитът ---
let exTimer;
function examRun(st) {
  clearInterval(exTimer); const N = st.q.length, put = () => store.set('exam', st); let ask = false;
  main.className = 'learn cardsp exam'; main.innerHTML = `<article><div class="extop"><h1>Пробен изпит</h1><span class="exclock" role="timer"></span></div><nav class="exnav" aria-label="Въпроси"></nav><section class="act"></section><div class="row exbtn"></div><div class="exask" role="status"></div></article>`;
  const nav = $('.exnav', main), box = $('.act', main), row = $('.exbtn', main), art = $('article', main), say = $('.exask', main);
  const nums = () => { nav.innerHTML = st.q.map((q, i) => `<button data-g="${i}" class="${exHas(q, st.a[i]) ? 'has' : ''}${st.flag.includes(i) ? ' flag' : ''}"${i === st.at ? ' aria-current="step"' : ''} aria-label="Въпрос ${i + 1}${exHas(q, st.a[i]) ? ', отговорен' : ''}${st.flag.includes(i) ? ', отбелязан' : ''}">${i + 1}</button>`).join(''); };
  const btns = () => { const f = st.flag.includes(st.at); row.innerHTML = `<button class="b" data-g="${st.at - 1}"${st.at ? '' : ' disabled'}>← Назад</button><button class="b${st.at < N - 1 ? ' pri' : ''}" data-g="${st.at + 1}"${st.at < N - 1 ? '' : ' disabled'}>Напред →</button><button class="b" data-flag aria-pressed="${f}">${f ? 'Махни отметката' : 'Отбележи за после'}</button><button class="b exend${st.at === N - 1 ? ' pri' : ''}" data-end>Предай</button>`; };
  const show = () => { const q = st.q[st.at]; ask = false; say.innerHTML = ''; box.innerHTML = `<h4>Въпрос ${st.at + 1} от ${N}. ${EX_NAME[q.t]}, ${EX_PTS[q.t] === 1 ? '1 точка' : EX_PTS[q.t] + ' точки'}</h4><div></div>`; exQuestion(box.lastChild, q, st.a[st.at], a => { st.a[st.at] = a; put(); nums(); }, true); nums(); btns(); };
  art.onclick = e => { const g = e.target.closest('[data-g]'); if (g) { st.at = +g.dataset.g; put(); show(); scrollTo(0, 0); return; }
    if (e.target.closest('[data-flag]')) { st.flag = st.flag.includes(st.at) ? st.flag.filter(x => x !== st.at) : [...st.flag, st.at]; put(); nums(); btns(); $('[data-flag]', row).focus(); }
    if (e.target.closest('[data-stay]')) { ask = false; say.innerHTML = ''; }
    if (e.target.closest('[data-end],[data-yes]')) { const left = st.q.filter((q, i) => !exHas(q, st.a[i])).length; if (!ask) { ask = true; say.innerHTML = `<p><b>${left ? left === 1 ? 'Остава 1 въпрос без пълен отговор.' : `Остават ${left} въпроса без пълен отговор.` : 'Всички въпроси имат отговор.'}</b> След предаването не можеш да ги променяш.</p><div class="row"><button class="b pri" data-yes>Предай изпита</button><button class="b" data-stay>Върни се</button></div>`; $('[data-yes]', say).focus(); say.scrollIntoView({ block: 'nearest' }); } else if (e.target.closest('[data-yes]')) exFinish(st, true); } };
  const clock = $('.exclock', main), tick = () => { if (!clock.isConnected) { clearInterval(exTimer); return; } if (!st.end) { clock.textContent = 'Без ограничение'; return; } const s = Math.max(0, Math.ceil((st.end - Date.now()) / 1000)); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; clock.classList.toggle('low', s <= 300); if (!s) exFinish(st); };
  show(); exTimer = setInterval(tick, 1000); tick();
}
function exFinish(st, early) {
  clearInterval(exTimer); st.done = early ? Date.now() : st.end; st.late = !early; const r = exTotal(st); store.set('exam', null); store.set('examLast', st); store.set('exams', [...store.get('exams', []), { d: st.done, n: st.q.length, pct: r.pct }].slice(-20));
  st.q.forEach((q, i) => { if (q.t === 'ask' && !r.p[i]) setCard(q.key, 0, today()); }); if (location.hash === '#/u/result') go(); else location.replace('#/u/result');
}

// --- резултат ---
function examResult() {
  const st = store.get('examLast'); if (!st) { location.replace('#/u/exam'); return 'Пробен изпит'; }
  const says = st.q.map((q, i) => q.t === 'say' ? i : -1).filter(i => i >= 0), rest = st.q.map((_, i) => i).filter(i => !says.includes(i));
  main.className = 'learn cardsp exam'; main.innerHTML = `<article><p class="where"><a href="#/u">← Всички уроци</a></p><h1>Резултат</h1><div class="exsum" role="status"></div>${says.length ? `<h2>Оцени писмените си отговори</h2><p class="hint">Отбележи кое от образеца присъства в отговора ти. Резултатът горе се променя веднага.</p>${says.map(i => `<section class="act" data-say="${i}"><h4>Въпрос ${i + 1}</h4><div></div></section>`).join('')}` : ''}
  <h2>Какво да повториш</h2><div class="exweak"></div><h2>Всички останали въпроси</h2><div class="exrev"></div><div class="row"><a class="b pri" href="#/u/exam">Нов изпит</a><a class="b" href="#/u/cards">Карти за преговор</a></div></article>`;
  const sum = () => { const r = exTotal(st), min = Math.max(1, Math.round((st.done - st.start) / 6e4)), sec = LEARN.map(c => { const a = st.q.map((q, i) => i).filter(i => st.q[i].s === c.id), m = a.reduce((s, i) => s + EX_PTS[st.q[i].t], 0); return a.length && { c, got: a.reduce((s, i) => s + r.p[i], 0), m }; }).filter(Boolean);
    $('.exsum', main).innerHTML = `<p class="expct">${r.pct}%<span>${exGrade(r.pct)}</span></p><p>${exNum(r.got)} от ${r.max} точки за ${min} мин.${st.late ? ' Времето изтече и изпитът се предаде сам.' : ''} Оценката е ориентировъчна: 50% е Среден 3, а 100% е Отличен 6.</p><table class="exsec">${sec.map(x => `<tr><td>${x.c.sec} ${html(x.c.title)}</td><td><i><b style="width:${x.got / x.m * 100}%"></b></i></td><td>${exNum(x.got)} от ${x.m}</td></tr>`).join('')}</table>`;
    const by = {}; st.q.forEach((q, i) => { const o = by[q.u] ||= [0, 0]; o[0] += r.p[i]; o[1] += EX_PTS[q.t]; }); const weak = Object.entries(by).filter(([, o]) => o[0] / o[1] < .6).sort((a, b) => b[1][1] - b[1][0] - (a[1][1] - a[1][0]));
    $('.exweak', main).innerHTML = weak.length ? `<ol class="ul">${weak.map(([u, o], i) => `<li><a href="#/u/${u}"><em>${i + 1}</em><span><b>${html(unitById[u].title)}</b><small>${unitById[u].c.sec} ${html(unitById[u].c.title)}</small></span><i>${exNum(o[0])} от ${o[1]} т.</i></a></li>`).join('')}</ol>` : '<p>Нямаш слаби теми в този изпит.</p>'; return r; };
  const r = sum(), hist = () => { const h = store.get('exams', []), x = h.findLast(y => y.d === st.done); if (x) { x.pct = exTotal(st).pct; store.set('exams', h); } };
  $$('[data-say]', main).forEach(d => { const i = +d.dataset.say; exQuestion(d.lastChild, st.q[i], st.a[i], a => { st.a[i] = a; store.set('examLast', st); sum(); hist(); }, false); });
  const rev = $('.exrev', main); rev.innerHTML = rest.map(i => { const q = st.q[i], k = r.p[i] / EX_PTS[q.t], t = q.k !== undefined ? exText(exBlock(q)) : q.t === 'wave' ? EX_WAVE[q.i][2] : exLesson(q.id).title; return `<details class="qa" data-i="${i}"><summary><span class="exk k${k === 1 ? 2 : k ? 1 : 0}">${k === 1 ? 'Вярно' : k ? 'Наполовина' : exHas(q, st.a[i]) ? 'Грешно' : 'Без отговор'}</span> <span>${i + 1}. ${md(t)}</span></summary><div class="exd"></div></details>`; }).join('');
  rev.addEventListener('toggle', e => { const d = e.target, x = $('.exd', d); if (!d.open || x.firstChild) return; const i = +d.dataset.i; exQuestion(x, st.q[i], st.a[i], () => {}, false); if (st.q[i].k !== undefined) $('.q', x).remove(); }, true);
  return 'Резултат от изпита';
}
