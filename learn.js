// Раздел „Учи“: #/u начало, #/u/<урок>, #/u/cards карти за преговор.
// Блокове: текст | {ask,opts,a,why} | {sim,go:[[текст, проверка(v), решение, трептящо?]]} | {order,q} | {draw,q} | {fill,q} | {say,key} | {table,cap} | {sym} {setup} {ms}
// В текста: „= “ определение, „! “ внимание, „+ “ извън учебника, **удебелено**, [[4.7]] връзка към схема.
const UNITS = LEARN.flatMap(c => c.units.map(u => ({ ...u, c }))), unitById = Object.fromEntries(UNITS.map(u => [u.id, u]));
const md = s => html(s).replace(/_\{([^}]+)\}/g, '<sub>$1</sub>').replace(/\^(?:\{([^}]+)\}|(\w))/g, '<sup>$1$2</sup>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[([\d.]+[аб]?)\]\]/g, '<a href="#/s/$1">фиг. $1</a>');
const prose = t => t.split(/\n\n+/).map(p => { const L = p.split('\n'), li = r => L.map(x => `<li>${md(x.replace(r, ''))}</li>`).join('');
  if (/^### /.test(p)) return `<h3>${md(p.slice(4))}</h3>`; if (/^## /.test(p)) return `<h2>${md(p.slice(3))}</h2>`;
  if (/^- /.test(p)) return `<ul>${li(/^- /)}</ul>`; if (/^\d\. /.test(p)) return `<ol>${li(/^\d\. /)}</ol>`;
  if (/^= /.test(p)) return `<p class="def">${md(p.slice(2))}</p>`; if (/^! /.test(p)) return `<p class="note warn"><b>Внимавай.</b> ${md(p.slice(2))}</p>`; if (/^\+ /.test(p)) return `<p class="note"><b>Извън учебника.</b> ${md(p.slice(2))}</p>`;
  return `<p>${md(p)}</p>`; }).join('');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ttable = (rows, cap) => `<div class="tw"><table class="tt big">${cap ? `<caption>${md(cap)}</caption>` : ''}<thead><tr>${rows[0].map(x => `<th>${md(x)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(x => `<td>${md(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// --- напредък и карти (кутии на Лайтнер) ---
const isAct = b => typeof b === 'object' && !!(b.ask || b.go || b.order || b.draw || b.fill || b.say);
const prog = id => ({ act: [], done: 0, ...store.get('learn', {})[id] }), saveProg = (id, p) => store.set('learn', { ...store.get('learn', {}), [id]: p });
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); }, GAPS = [0, 1, 3, 7, 14, 30, 60];
const cardOf = k => { const [u, i] = k.split('/'), U = unitById[u]; if (!U) return null; if (i[0] === 'a') { const b = U.b[+i.slice(1)]; return b?.ask ? { u: U, q: b.ask, a: `**${b.opts[b.a]}.** ${b.why}` } : null; } const c = U.cards[+i]; return c && { u: U, q: c[0], a: c[1] }; };
const allCards = () => store.get('cards', {}), setCard = (k, b, d) => store.set('cards', { ...allCards(), [k]: { b, d } });
const due = () => { const t = today(); return Object.entries(allCards()).filter(([k, c]) => c.d <= t && cardOf(k)).map(([k]) => k); };

// --- начало на раздела ---
function learnHome() {
  main.className = 'home learnhome'; const n = due().length, tot = Object.keys(allCards()).filter(cardOf).length, seen = UNITS.map(u => prog(u.id)), at = Math.max(0, seen.findLastIndex(p => p.act.length || p.done)), next = UNITS.slice(at).find(u => !prog(u.id).done) || UNITS.find(u => !prog(u.id).done);
  main.innerHTML = `<div class="hh"><h1>Учи теорията</h1><p>Във всеки урок първо пробваш, после разбираш защо, накрая се проверяваш. Сгрешеното се връща като карта за преговор.</p><div class="row">${next ? `<a class="b pri" href="#/u/${next.id}">${seen.some(p => p.act.length || p.done) ? 'Продължи' : 'Започни'}: ${html(next.title)}</a>` : ''}${tot ? `<a class="b${n || next ? '' : ' pri'}" href="#/u/cards">${n ? `Преговор: ${n} за днес` : `Карти: ${tot}`}</a>` : ''}<a class="b" href="#/u/exam">${store.get('exam') ? 'Продължи изпита' : 'Пробен изпит'}</a></div></div>
  ${LEARN.map((c, k) => { const d = c.units.filter(u => prog(u.id).done).length, all = UNITS.filter(u => u.c.ch === c.ch); return `${LEARN[k - 1]?.ch === c.ch ? '' : `<h2 class="chh" id="ch${c.ch}">${html(BOOK[c.ch - 1][0])}<small>${all.filter(u => prog(u.id).done).length} от ${all.length} урока</small></h2>`}<section><h3><b>${c.sec}</b>${html(c.title)}</h3><p class="sub">${html(c.lead)} Стр. ${c.pages[0]}–${c.pages[1]}. Минати: ${d} от ${c.units.length}.</p><ol class="ul">${c.units.map((u, i) => { const p = prog(u.id), N = u.b.filter(isAct).length; return `<li><a href="#/u/${u.id}" class="${p.done ? 'ok' : ''}"><em>${p.done ? '✓' : i + 1}</em><span><b>${html(u.title)}</b><small>${md(u.goal)}</small></span><i>${p.done ? 'минат' : p.act.length ? `${p.act.length} от ${N}` : `около ${u.min} мин`}</i></a></li>`; }).join('')}</ol></section>`; }).join('')}
  <p class="sub">Готови са глави 3 и 4. Останалите глави са достъпни като <a href="#/">схеми</a> и <a href="#/p/3">страници от учебника</a>.</p>`;
}

// --- урок ---
function unit(u) {
  const p = prog(u.id), i = UNITS.indexOf(u), acts = u.b.map((b, k) => isAct(b) ? k : -1).filter(k => k >= 0), nx = UNITS[i + 1], pv = UNITS[i - 1];
  main.className = 'learn'; main.innerHTML = `<nav class="toc" aria-label="Уроци"><a href="#/u">← Всички уроци</a><ol>${u.c.units.map(x => `<li><a href="#/u/${x.id}"${x.id === u.id ? ' aria-current="page"' : ''} class="${prog(x.id).done ? 'ok' : ''}">${html(x.title)}</a></li>`).join('')}</ol></nav>
  <article><p class="where"><a href="#/u">${u.c.title}</a>, урок ${u.c.units.findIndex(x => x.id === u.id) + 1} от ${u.c.units.length}. <a href="#/p/${u.page}">Учебник, стр. ${u.page}</a></p><h1>${html(u.title)}</h1><p class="lead"><b>Целта:</b> ${md(u.goal)}</p><div class="bar" role="progressbar" aria-label="Изпълнени задачи" aria-valuemin="0" aria-valuemax="${acts.length}"><i></i></div><div class="bks"></div>
  <footer class="end"></footer></article>`;
  const bar = $('.bar', main), end = $('.end', main);
  const upd = () => { const k = p.act.length, left = acts.length - k; bar.setAttribute('aria-valuenow', k); $('i', bar).style.width = `${acts.length ? k / acts.length * 100 : 100}%`;
    end.innerHTML = p.done ? `<p><b>Урокът е минат.</b> ${u.cards.length} карти са добавени за преговор.</p><div class="row">${nx ? `<a class="b pri" href="#/u/${nx.id}">Напред: ${html(nx.title)}</a>` : ''}<a class="b" href="#/u/cards">Към картите</a></div>`
      : `<p>${left ? `${left === 1 ? 'Остава 1 задача' : `Остават ${left} задачи`}. Можеш да завършиш и без тях.` : 'Всички задачи са готови.'}</p><div class="row"><button class="b${left ? '' : ' pri'}" data-fin>Завърши урока</button>${pv ? `<a class="b" href="#/u/${pv.id}">← ${html(pv.title)}</a>` : ''}</div>`; };
  end.onclick = e => { if (!e.target.closest('[data-fin]')) return; p.done = today(); saveProg(u.id, p); u.cards.forEach((_, k) => { const key = `${u.id}/${k}`; if (!allCards()[key]) setCard(key, 1, today() + 1); }); upd(); $('.toc [aria-current]', main).classList.add('ok'); $('a', end).focus(); };
  const hit = k => { if (!p.act.includes(k)) { p.act.push(k); saveProg(u.id, p); upd(); } };
  const bks = $('.bks', main);
  u.b.forEach((b, k) => { const d = document.createElement('section'); bks.append(d);
    if (typeof b === 'string') { d.className = 'prose'; d.innerHTML = prose(b); return; }
    if (b.table) { d.className = 'prose'; d.innerHTML = ttable(b.table, b.cap); return; }
    d.className = 'act'; if (isAct(b) && p.act.includes(k)) d.classList.add('was');
    const f = b.ask ? askB : b.go ? simB : b.order ? orderB : b.draw ? drawB : b.fill ? fillB : b.say ? sayB : b.sym ? symB : b.setup ? setupB : msB; f(d, b, () => { d.classList.add('was'); hit(k); }, `${u.id}/a${k}`); });
  upd();
}
const res = (ok, t) => `<p class="${ok ? 'good' : 'bad'}" role="status"><b>${ok ? 'Точно така.' : 'Не съвсем.'}</b> ${t}</p>`;
function askB(d, b, done, key) {
  const o = shuffle(b.opts.map((t, i) => [t, i])); d.innerHTML = `<h4>Помисли</h4><p class="q">${md(b.ask)}</p><div class="opts">${o.map(([t, i]) => `<button data-o="${i}">${md(t)}</button>`).join('')}</div><div class="out"></div>`;
  d.onclick = e => { const x = e.target.closest('[data-o]'); if (!x) return; const ok = +x.dataset.o === b.a; $$('[data-o]', d).forEach(q => { q.disabled = true; if (+q.dataset.o === b.a) q.classList.add('yes'); else if (q === x) q.classList.add('no'); }); $('.out', d).innerHTML = res(ok, md(b.why) + (ok ? '' : ' <small>Въпросът ще се появи и в картите.</small>')); if (!ok) setCard(key, 0, today()); done(); };
}
const viewOf = (eng, doc, t0) => { const v = n => eng.val(n); v.up = n => (eng.trace[netOf(doc, n)] || []).filter(([t, x], i, a) => t > t0 && x === 1 && a[i - 1]?.[1] !== 1).length; return v; };
function simB(d, b, done) {
  const id = typeof b.sim === 'string' ? b.sim : null, src = id ? CIRC[id] : b.sim; let at = 0, t0 = 0;
  d.innerHTML = `<h4>Пробвай</h4><p class="q">${md(b.title)}${id ? ` <a class="src" href="#/s/${id}">Цялата схема ${id}</a>` : ''}</p><ol class="goals">${b.go.map(g => `<li>${md(g[0])}</li>`).join('')}</ol><div class="row"><button class="b" data-show>Покажи ми стъпката</button><button class="b" data-again>Отначало</button></div><div class="lab mini${b.scope ? ' sc' : ''}"></div>`;
  const L = new Lab($('.lab', d), { lesson: { ...(id ? byId[id] : {}), presets: [] }, text: src.c, init: src.init }), li = $$('.goals li', d);
  const paint = () => { li.forEach((x, i) => { x.className = i < at ? 'ok' : i === at ? 'now' : ''; }); $('[data-show]', d).disabled = at >= li.length; };
  L.onchange = () => { const g = b.go[at]; if (!g || !g[3] && (L.queue.length || L.eng.next() < Infinity)) return; if (g[1](viewOf(L.eng, L.doc, t0))) { at++; t0 = L.eng.t; paint(); if (at === li.length) { done(); if (g[3]) L.paused = true, L.labels(); } } };
  $('[data-show]', d).onclick = () => { const g = b.go[at]; if (!g) return; L.paused = false; L.running = false; L.labels(); L.queue = []; g[2].forEach(s => L.queue.push({ set: s, half: L.clk && L.clk.id in s })); };
  $('[data-again]', d).onclick = () => { at = 0; t0 = 0; L.act('reset'); L.paused = false; L.labels(); paint(); };
  d.addEventListener('pointerdown', () => { lab = L; }); paint(); lab ||= L;
}
function orderB(d, b, done) {
  const n = b.order.length; let got = [];
  const o = shuffle(b.order.map((_, i) => i)); if (o.every((x, i) => x === i)) o.reverse();
  const draw = () => { d.innerHTML = `<h4>Подреди</h4><p class="q">${md(b.q)}</p><ol class="slots">${got.map(i => `<li>${md(b.order[i])}</li>`).join('')}</ol><div class="opts">${o.filter(i => !got.includes(i)).map(i => `<button data-o="${i}">${md(b.order[i])}</button>`).join('')}</div><div class="out">${got.length === n ? res(true, 'Това е редът.') : ''}</div>`; };
  draw(); d.onclick = e => { const x = e.target.closest('[data-o]'); if (!x) return; const i = +x.dataset.o;
    if (i === got.length) { got.push(i); draw(); if (got.length === n) done(); else $('[data-o]', d)?.focus(); } else { x.classList.add('no'); $('.out', d).innerHTML = res(false, got.length ? `Какво следва веднага след „${md(b.order[got.at(-1)])}“?` : 'От какво започва всичко?'); } };
}
// Отговорът за диаграмите се смята, не се пише на ръка.
const waveQ = w => { let q = 0; return [...w.C].map((c, i) => { const up = i && c === '1' && w.C[i - 1] === '0', x = n => +w[n][i - 1]; if (w.kind === 'latch') { if (c === '1') q = +w.D[i]; } else if (up) q = w.kind === 'rise' ? x('D') : w.kind === 't' ? q ^ x('T') : x('J') ? (x('K') ? 1 - q : 1) : x('K') ? 0 : q; return q; }); };
// Поле за чертане на Q. me се променя на място; put се вика при всяка промяна.
function waveUI(box, w, me, put) {
  const ins = Object.keys(w).filter(k => k !== 'kind'), N = w.C.length, ans = waveQ(w), X = 34, W = 26, H = 44, full = X + N * W + 6, y = r => 12 + r * H;
  const path = (a, r) => { let p = ''; a.forEach((v, i) => { const Y = y(r) + (+v ? 0 : 24); p += `${i ? 'L' : 'M'}${X + i * W} ${Y}L${X + (i + 1) * W} ${Y}`; }); return p; };
  const ed = [...w.C].map((c, i) => i && c === '1' && w.C[i - 1] === '0' ? i : 0).filter(Boolean), R = ins.length;
  const draw = shown => { box.innerHTML = `<svg viewBox="0 0 ${full} ${y(R) + 34}" style="min-width:${Math.min(full, 560)}px" role="img" aria-label="Времедиаграма">${ed.map(i => `<path class="edge" d="M${X + i * W} 4V${y(R) + 30}"/>`).join('')}${ins.map((n, r) => `<text x="4" y="${y(r) + 18}">${n}</text><path class="w" d="${path([...w[n]], r)}"/>`).join('')}<text x="4" y="${y(R) + 18}">Q</text>${shown ? ans.map((v, i) => v !== me[i] ? `<rect class="err" x="${X + i * W}" y="${y(R) - 4}" width="${W}" height="32"/>` : '').join('') + `<path class="w a" d="${path(ans, R)}"/>` : ''}<path class="w me" d="${path(me, R)}"/>${put ? me.map((v, i) => `<rect class="hit" data-c="${i}" x="${X + i * W}" y="${y(R) - 8}" width="${W}" height="40" tabindex="0" role="switch" aria-checked="${!!v}" aria-label="Q, интервал ${i + 1}"/>`).join('') : ''}</svg>`; };
  if (!put) return { draw, ans, N };
  let pen = null, at = 0; const cell = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-c]'), set = (i, v) => { if (me[i] !== v) { me[i] = v; put(); draw(); } };
  box.onpointerdown = e => { const c = cell(e); if (!c || !box.contains(c)) return; e.preventDefault(); at = +c.dataset.c; pen = 1 - me[at]; set(at, pen); };
  box.onpointermove = e => { if (pen === null || !e.buttons) { pen = null; return; } const c = cell(e); if (!c || !box.contains(c)) return; const i = +c.dataset.c; while (at !== i) { at += Math.sign(i - at); set(at, pen); } }; box.onpointerup = box.onpointercancel = () => { pen = null; };
  box.onkeydown = e => { const c = e.target.closest('[data-c]'); if (!c) return; const i = +c.dataset.c; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(i, 1 - me[i]); $(`[data-c="${i}"]`, box).focus(); } const j = { ArrowRight: i + 1, ArrowLeft: i - 1 }[e.key]; if (j !== undefined) { e.preventDefault(); $(`[data-c="${j}"]`, box)?.focus(); } };
  return { draw, ans, N };
}
function drawB(d, b, done) {
  d.innerHTML = `<h4>Начертай Q</h4><p class="q">${md(b.q)}</p><p class="hint">Натискай или плъзгай по реда Q, за да го вдигаш и сваляш.</p><div class="wv"></div><div class="row"><button class="b pri" data-chk>Провери</button><button class="b" data-clr>Изчисти</button></div><div class="out"></div>`;
  const me = Array(b.draw.C.length).fill(0), { draw, ans, N } = waveUI($('.wv', d), b.draw, me, () => { $('.out', d).innerHTML = ''; }); draw();
  $('[data-chk]', d).onclick = () => { const bad = ans.filter((v, i) => v !== me[i]).length; draw(true); $('.out', d).innerHTML = res(!bad, bad ? `Различават се ${bad} от ${N} интервала, оцветени са. Пунктирът е верният ход. Поправи ги и провери пак.` : 'Q е точно такъв.'); if (!bad) done(); };
  $('[data-clr]', d).onclick = () => { me.fill(0); $('.out', d).innerHTML = ''; draw(); };
}
function fillB(d, b, done) {
  const { head, rows } = b.fill, m = head.length - 1, me = rows.map(() => null);
  d.innerHTML = `<h4>Попълни</h4><p class="q">${md(b.q)}</p><div class="tw"><table class="tt big"><thead><tr>${head.map(h => `<th>${md(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr>${r.slice(0, m).map(x => `<td>${x}</td>`).join('')}<td><button class="cell" data-r="${i}" aria-label="${head[m]} в ред ${i + 1}">?</button></td></tr>`).join('')}</tbody></table></div><button class="b pri" data-chk>Провери</button><div class="out"></div>`;
  d.onclick = e => { const x = e.target.closest('[data-r]'); if (x) { const i = +x.dataset.r; me[i] = me[i] === null ? 1 : 1 - me[i]; x.textContent = me[i]; x.className = 'cell'; return; } if (!e.target.closest('[data-chk]')) return;
    if (me.includes(null)) { $('.out', d).innerHTML = '<p role="status">Попълни всички редове.</p>'; return; } let bad = 0; $$('.cell', d).forEach((c, i) => { const ok = me[i] === rows[i][m]; bad += !ok; c.className = 'cell ' + (ok ? 'yes' : 'no'); }); $('.out', d).innerHTML = res(!bad, bad ? `Сгрешени редове: ${bad}. Поправи червените. ${md(b.why)}` : md(b.why)); if (!bad) done(); };
}
function sayB(d, b, done) {
  d.innerHTML = `<h4>Кажи го с твои думи</h4><p class="q">${md(b.say)}</p><textarea rows="5" aria-label="Твоят отговор" placeholder="Пиши тук или отговори на глас"></textarea><button class="b pri">Сравни с образеца</button><div class="out"></div>`;
  $('button', d).onclick = () => { $('.out', d).innerHTML = `<p>Отметни това, което каза:</p>${b.key.map(k => `<label class="chk"><input type="checkbox"><span>${md(k)}</span></label>`).join('')}<p class="cnt" role="status"></p>`; const c = () => { const n = $$('input:checked', d).length; $('.cnt', d).textContent = n === b.key.length ? 'Пълен отговор.' : `${n} от ${b.key.length}. Прочети пак това, което липсва.`; }; c(); $('.out', d).onchange = c; done(); };
}
function symB(d) {
  const s = (pin, extra, t) => `<figure><svg viewBox="0 0 120 84" aria-hidden="true"><path d="M34 12h52v60H34zM8 26h26M8 58h${/o/.test(extra) ? 18 : 26}M86 26h26M94 58h18"/><circle cx="90" cy="58" r="4"/>${/o/.test(extra) ? '<circle cx="30" cy="58" r="4"/>' : ''}${/>/.test(extra) ? '<path d="M34 52l8 6-8 6"/>' : ''}${/m/.test(extra) ? '<path d="M70 21h7v7M70 53h7v7"/>' : ''}<text x="38" y="30">D</text><text x="${/>/.test(extra) ? 45 : 38}" y="62">${pin}</text></svg><figcaption>${t}</figcaption></figure>`;
  d.innerHTML = `<h4>Как се четат символите</h4><div class="syms">${s('E', '', 'По ниво 1')}${s('C', '>', 'По нарастващ фронт')}${s('C', '>o', 'По спадащ фронт')}${s('C', 'm', 'M-S: отложен изход')}${s('C', '>m', 'Със заключен вход')}</div>`;
}
function setupB(d) {
  const ts = 20, th = 5, tq = 15; d.innerHTML = `<h4>Пробвай</h4><p class="q">Мести момента, в който D се сменя от 0 на 1. Фронтът на C е в нулата.</p><label class="sl">D се сменя <input type="range" min="-40" max="40" value="-30"> <output></output></label><div class="wv"></div><div class="out" role="status"></div>`;
  const r = $('input', d), go = () => { const x = +r.value, X = t => 230 + t * 4.2, bad = x > -ts && x < th, q = x <= -ts ? 1 : 0; $('output', d).textContent = x < 0 ? `${-x} ns преди фронта` : x ? `${x} ns след фронта` : 'точно на фронта';
    const e = X(tq); $('.wv', d).innerHTML = `<svg viewBox="0 0 440 190" style="min-width:330px" role="img" aria-label="D, C и Q спрямо фронта"><rect class="win${bad ? ' err' : ''}" x="${X(-ts)}" y="8" width="${(ts + th) * 4.2}" height="150"/><path class="edge" d="M${X(0)} 8V160"/><text x="4" y="38">D</text><path class="w" d="M34 48H${X(x) - 4}L${X(x) + 4} 22H430"/><text x="4" y="92">C</text><path class="w" d="M34 102H${X(0)}V76H${X(34)}V102H430"/><text x="4" y="146">Q</text>${bad ? `<path class="w" d="M34 156H${e}"/><rect class="err" x="${e}" y="128" width="${430 - e}" height="30"/><text x="${e + 40}" y="149">? 0 или 1</text>` : `<path class="w a2" d="M34 156H${e}${q ? 'V130' : ''}H430"/>`}<text class="s" x="${X(-ts / 2) - 7}" y="178">t<tspan dy="3" font-size="9">s</tspan></text><text class="s" x="${X(th / 2) - 6}" y="178">t<tspan dy="3" font-size="9">h</tspan></text></svg>`;
    $('.out', d).innerHTML = `<p class="${bad ? 'bad' : 'good'}">${bad ? `D се сменя в забранения прозорец (${ts} ns преди и ${th} ns след фронта). Не е гарантирано какво ще се запише.` : q ? 'D е установен навреме. Записва се 1 и се появява на Q след време на превключване.' : 'D се сменя след прозореца. Записва се старата стойност 0.'}</p>`; };
  r.oninput = go; go();
}
function msB(d) {
  d.innerHTML = `<h4>Пробвай</h4><p class="q">Мести времето по тактовия импулс и гледай кое стъпало е разрешено.</p><label class="sl">Време <input type="range" min="0" max="100" value="20"></label><label class="chk"><input type="checkbox"><span>Инверторът е с по-висок праг (грешно)</span></label><div class="wv"></div><div class="out" role="status"></div>`;
  const [r, c] = $$('input', d), go = () => { const t = +r.value, wrong = c.checked, vi = wrong ? .68 : .32, vm = wrong ? .32 : .68, u = x => x < 10 ? 0 : x < 40 ? (x - 10) / 30 : x < 60 ? 1 : x < 90 ? (90 - x) / 30 : 0, U = u(t), S = U < vi, M = U > vm, X = x => 60 + x * 3.6, Y = v => 130 - v * 100;
    const pts = [[10 + 30 * .32, .32, 'a'], [10 + 30 * .68, .68, 'b'], [90 - 30 * .68, .68, 'c'], [90 - 30 * .32, .32, 'd']];
    $('.wv', d).innerHTML = `<svg viewBox="0 0 440 150" style="min-width:330px" role="img" aria-label="Тактов импулс с прагове"><path class="edge" d="M60 ${Y(vi)}H424"/><path class="edge" d="M60 ${Y(vm)}H424"/><text class="s" x="2" y="${Y(vi) + 4}">инвертор</text><text class="s" x="2" y="${Y(vm) + 4}">управл.</text><path class="w" d="M${X(0)} ${Y(0)}H${X(10)}L${X(40)} ${Y(1)}H${X(60)}L${X(90)} ${Y(0)}H${X(100)}"/>${pts.map(([x, v, n]) => `<circle class="pt" cx="${X(x)}" cy="${Y(v)}" r="3"/><text x="${X(x) + (x < 50 ? -16 : 8)}" y="${Y(v) - 4}">${n}</text>`).join('')}<circle class="now" cx="${X(t)}" cy="${Y(U)}" r="7"/></svg><div class="two"><span class="${M ? 'on' : ''}">Управляващ: ${M ? 'разрешен' : 'забранен'}</span><span class="${S ? 'on' : ''}">Управляван: ${S ? 'разрешен' : 'забранен'}</span></div>`;
    $('.out', d).innerHTML = `<p class="${M && S ? 'bad' : M || S ? 'good' : ''}">${M && S ? 'И двата са разрешени: входът минава направо на изхода.' : M ? 'Управляващият записва входа. Изходът не се променя.' : S ? 'Управляваният предава запомненото на изхода.' : 'И двата са забранени. Това е безопасната пауза между двете врати.'}</p>`; };
  r.oninput = c.onchange = go; go();
}

// --- карти ---
function cards(all) {
  const ks = Object.keys(allCards()).filter(cardOf); let q = shuffle(all ? ks : due()); const N = q.length; main.className = 'learn cardsp';
  const draw = () => { const k = q[0], c = k && cardOf(k);
    main.innerHTML = `<article><p class="where"><a href="#/u">← Всички уроци</a></p><h1>Карти за преговор</h1>${!c ? `<div class="card"><p class="q">${N ? 'Готово за днес.' : ks.length ? 'Днес няма карти за преговор.' : 'Още нямаш карти.'}</p><p>${ks.length ? `Общо имаш ${ks.length}. Всяка се връща, когато е време да я припомниш.` : 'Завърши урок и картите му ще се появят тук.'}</p></div><div class="row">${ks.length ? '<button class="b" data-all>Упражни всички</button>' : ''}<a class="b pri" href="#/u">Към уроците</a></div>`
      : `<p>Остават ${q.length}. Отговори наум или на глас, после обърни.</p><div class="card"><p class="where">${html(c.u.title)}</p><p class="q">${md(c.q)}</p><div class="ans" hidden><p>${md(c.a)}</p><a href="#/u/${c.u.id}">Към урока</a></div></div><div class="row"><button class="b pri" data-flip>Покажи отговора</button></div>`}</article>`; };
  draw(); main.onclick = e => { if (!main.classList.contains('cardsp')) return; if (e.target.closest('[data-all]')) { cards(true); return; }
    if (e.target.closest('[data-flip]')) { $('.ans', main).hidden = false; $('.row', main).innerHTML = '<button class="b" data-g="0">Не знаех</button><button class="b" data-g="1">Трудно</button><button class="b pri" data-g="2">Знаех</button>'; $('[data-g="2"]', main).focus(); return; }
    const g = e.target.closest('[data-g]'); if (!g) return; const k = q.shift(), { b, d } = allCards()[k], v = +g.dataset.g;
    if (v === 0) { setCard(k, 0, today()); q.push(k); } else if (v === 1 || d <= today()) { const nb = v === 1 ? Math.max(1, b) : Math.min(GAPS.length - 1, b + 1); setCard(k, nb, today() + (v === 1 ? 1 : GAPS[nb])); } draw(); $('[data-flip]', main)?.focus(); };
}
function learn(id) { if (id === 'cards') { cards(); return 'Карти за преговор'; } if (id === 'exam') return examPage(); if (id === 'result') return examResult(); const u = unitById[id]; if (u) { unit(u); return u.title; } learnHome(); return 'Учи теорията'; }
