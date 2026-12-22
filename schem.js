// Чертане на схеми: геометрия на елементите, автоматично трасиране и SVG. 1 единица = 10 px.
const U = 10;
const isTr = p => /^([NP]M|NPN|PNP)$/.test(p.t), pwr = p => p.pl && (isTr(p) || p.t === 'SEG' || p.t === 'LED');
const DX = { L: -1, R: 1, T: 0, B: 0 }, DY = { L: 0, R: 0, T: -1, B: 1 };

function size(p) {
  const T = TYPES[p.t], v = p.dir === 'd' || p.dir === 'u';
  if (p.t === 'IN' || p.t === 'OUT') return v ? { w: 2, h: 3 } : { w: 4, h: 2 };
  if (T.gate || T.sw) { const h = T.sw ? 2 : 2 * p.n; return v ? { w: h, h: 6 } : { w: 6, h }; }
  if (T.matrix) return { w: 9 + 4 * p.n + 3 * p.m, h: 4 * p.n + 3 + 2 * p.and.length };
  const at = s => pinList(p).reduce((m, q) => q.side === s ? Math.max(m, q.k + 1) : m, 0), rows = Math.max(at('L'), at('R'));
  if (p.t === 'BUS' && p.pl) return { w: p.w || 2, h: 2 };
  if (p.dir && /^[NP]M$/.test(p.t)) return { w: 6, h: 4 };
  if (p.t === 'BUS') return { w: 4, h: (rows - 1) * (p.gap || 2) + 2 };
  if (p.pl) { const k = p.px || 2; return { w: Math.max(p.w || T.w, k * at('T') + 2 - k, k * at('B') + 2 - k), h: Math.max(p.h || T.h || (T.src ? 6 : 0), 2 * rows) }; }
  return { w: p.w || T.w, h: Math.max(2 * rows, T.h || 0) };
}
function turn(p, a, b) { // местна точка (a надлъж, b напречно) -> координати на чертежа
  const d = p.dir; return d === 'd' ? [p.x + b, p.y + a] : d === 'u' ? [p.x + b, p.y + 6 - a] : d === 'l' ? [p.x + 6 - a, p.y + b] : [p.x + a, p.y + b];
}
function pinXY(p, q) {
  const { w, h } = size(p), T = TYPES[p.t];
  if (p.t === 'IN') return q.side === 'B' ? [p.x + 1, p.y + 3] : q.side === 'T' ? [p.x + 1, p.y] : q.side === 'L' ? [p.x, p.y + 1] : [p.x + 4, p.y + 1];
  if (p.t === 'OUT') return q.side === 'T' ? [p.x + 1, p.y] : q.side === 'B' ? [p.x + 1, p.y + 3] : q.side === 'R' ? [p.x + 4, p.y + 1] : [p.x, p.y + 1];
  if (T.gate) return q.id === 'Y' ? turn(p, 6, p.n) : turn(p, 0, 1 + 2 * q.k);
  if (T.sw) return q.id === 'A' ? turn(p, 0, 1) : q.id === 'Y' ? turn(p, 6, 1) : turn(p, 3, (p.t === 'KEY') !== !!p.flip ? 2 : 0);
  if (T.matrix) return q.side === 'L' ? [p.x, p.y + 3 + 4 * q.k] : [p.x + w, p.y + 2 + 3 * q.k];
  if (p.t === 'BUS' && !p.pl) return q.id === 'Y' ? [p.x + 4, p.y + (p.out ?? h >> 1)] : [p.x, p.y + 1 + (p.gap || 2) * q.k];
  if (q.side === 'T' || q.side === 'B') return [p.x + (p.pl ? 1 + (p.px || 2) * q.k : w >> 1), q.side === 'T' ? p.y : p.y + h];
  return [q.side === 'L' ? p.x : p.x + w, p.y + 1 + 2 * q.k];
}
// всички връзки по мрежи: {net: {src:{x,y,side}, sinks:[...]}}
function netsOf(doc) {
  const N = {}, lit = [];
  for (const p of Object.values(doc.parts)) for (const q of pinList(p)) {
    const [x, y] = pinXY(p, q), e = { x, y, side: q.side, p, q };
    if (isOut(p, q)) (N[p.id + '.' + q.id] ??= { sinks: [] }).src = e;
    else { const n = netOf(doc, p.in[q.id]); if (n === '0' || n === '1') lit.push({ ...e, v: +n }); else if (n) (N[n] ??= { sinks: [] }).sinks.push(e); }
  }
  for (const b of doc.bus || []) for (const k of [1, 2, 3]) delete N[b.replace(/0$/, k)];
  const ind = []; // индикатор до вече показан изход: етикет вместо проводник
  for (const k in N) { if (!N[k].src) { delete N[k]; continue; } const o = N[k].sinks.find(e => e.p.t === 'OUT'); if (o) N[k].sinks = N[k].sinks.filter(e => e.p.t !== 'HEX' || !ind.push({ n: k, e, as: nameOf(o.p) })); }
  return { N, lit, ind };
}

function route(doc, tags = []) {
  const { N, lit, ind } = netsOf(doc), P = Object.values(doc.parts);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of P) { const s = size(p); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + s.w); y1 = Math.max(y1, p.y + s.h); }
  for (const l of doc.rails || []) for (const [x, y] of l.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (!P.length) return { wires: {}, tags: [], lit, box: [0, 0, 60, 34] };
  const M = 6; x0 -= M; y0 -= M; x1 += M; y1 += M;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, id = (x, y) => (y - y0) * W + x - x0, D = [[1, 0], [0, 1], [-1, 0], [0, -1]], step = [1, W, -1, -W];
  const wall = new Uint8Array(W * H), near = new Uint8Array(W * H), useH = new Int32Array(W * H), useV = new Int32Array(W * H), node = new Int32Array(W * H); // node: завой, възел или извод
  for (const p of P) { const s = size(p); for (let x = p.x; x <= p.x + s.w; x++) for (let y = p.y; y <= p.y + s.h; y++) wall[id(x, y)] = 1;
    for (let x = p.x - 1; x <= p.x + s.w + 1; x++) for (let y = p.y - 1; y <= p.y + s.h + 1; y++) near[id(x, y)] = 1; }
  const out = e => [e.x + DX[e.side], e.y + DY[e.side]];
  const tagged = new Set(tags.map(t => netOf(doc, t))), names = Object.keys(N), num = {}, T = [];
  names.forEach((n, k) => num[n] = k + 1);
  for (const n of names) for (const e of [N[n].src, ...N[n].sinks]) { const [x, y] = out(e); node[id(x, y)] ||= num[n]; }
  for (const e of [...lit, ...ind.map(t => t.e)]) { const [x, y] = out(e); wall[id(x, y)] = 1; }
  const span = n => { const a = [N[n].src, ...N[n].sinks]; return Math.max(...a.map(e => e.x)) - Math.min(...a.map(e => e.x)) + Math.max(...a.map(e => e.y)) - Math.min(...a.map(e => e.y)); };
  const cells = pts => { const c = [id(...pts[0])]; for (let i = 1; i < pts.length; i++) { let [x, y] = pts[i - 1]; const [a, b] = pts[i]; if (x !== a && y !== b) { c.push(id(a, b)); continue; } while (x !== a || y !== b) { // наклонените отсечки (кръстосаните връзки на тригерите) са само двата си края
      x += Math.sign(a - x); y += Math.sign(b - y); c.push(id(x, y)); } } return c; };
  const mark = (path, k) => path.forEach((c, i) => { const a = path[i - 1], b = path[i + 1]; for (const o of [a, b]) if (o !== undefined) Math.abs(o - c) === 1 ? useH[c] = k : useV[c] = k; if (a === undefined || b === undefined || Math.abs(a - c) !== Math.abs(b - c)) node[c] = k; });
  const rails = {}, opt = {}; for (const l of doc.rails || []) { const n = netOf(doc, l.net); if (!N[n]) continue; const c = cells(l.pts); (rails[n] ??= []).push(c); opt[n] = l.opt; mark(c, num[n]); }
  const order = names.filter(n => N[n].sinks.length && !tagged.has(n)).sort((a, b) => !!rails[b] - !!rails[a] || span(a) - span(b));
  const g = new Float64Array(W * H * 4), from = new Int32Array(W * H * 4), seen = new Int32Array(W * H * 4); let stamp = 0;
  const wires = {}, fail = [];
  function link(sx, sy, side, k, tree) { // от извода до най-близката точка на дървото
    stamp++; let tx0 = 1e9, ty0 = 1e9, tx1 = -1, ty1 = -1; for (const c of tree) { const x = c % W, y = c / W | 0; tx0 = Math.min(tx0, x); tx1 = Math.max(tx1, x); ty0 = Math.min(ty0, y); ty1 = Math.max(ty1, y); }
    const hh = c => { const x = c % W, y = c / W | 0; return Math.max(tx0 - x, 0, x - tx1) + Math.max(ty0 - y, 0, y - ty1); };
    const Q = []; const push = (f, s) => { let i = Q.length; Q.push([f, s]); while (i) { const p = i - 1 >> 1; if (Q[p][0] <= f) break; Q[i] = Q[p]; i = p; } Q[i] = [f, s]; };
    const pop = () => { const r = Q[0], e = Q.pop(); if (Q.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= e[0]) break; Q[i] = Q[c]; i = c; } Q[i] = e; } return r; };
    const s0 = id(sx, sy), d0 = { R: 0, B: 1, L: 2, T: 3 }[side], st = s0 * 4 + d0; g[st] = 0; seen[st] = stamp; from[st] = -1; push(hh(s0), st);
    while (Q.length) {
      const [, s] = pop(), c = s >> 2, d = s & 3; if (seen[s] === -stamp) continue; seen[s] = -stamp;
      if (tree.has(c)) { const path = []; let q = s; while (q >= 0) { path.push(q >> 2); q = from[q]; } return path; }
      const x = c % W, y = c / W | 0;
      for (let e = 0; e < 4; e++) {
        if ((e + 2 & 3) === d && c !== s0) continue; if (c === s0 && e !== d && (e + 2 & 3) === d) continue;
        const nx = x + D[e][0], ny = y + D[e][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const m = c + step[e], bend = e !== d, hor = !(e & 1);
        if (bend && (useH[c] && useH[c] !== k || useV[c] && useV[c] !== k)) continue; // завой върху чужд проводник
        if (wall[m] || node[m] && node[m] !== k) continue;
        const same = hor ? useH[m] : useV[m], cross = hor ? useV[m] : useH[m]; if (same && same !== k) continue;
        if (tree.has(m) && cross && cross !== k) continue;
        const v = g[s] + 1 + (bend ? 4 : 0) + (cross && cross !== k ? 2.5 : 0) + (near[m] ? .6 : 0), t = m * 4 + e;
        if (Math.abs(seen[t]) !== stamp || seen[t] === stamp && v < g[t]) { g[t] = v; seen[t] = stamp; from[t] = s; push(v + hh(m), t); }
      }
    }
    return null;
  }
  for (const n of order) {
    const k = num[n], [ax, ay] = out(N[n].src), rl = rails[n], tree = new Set(rl ? rl.flat() : [id(ax, ay)]), segs = rl ? [...rl] : [], bad = [];
    const sinks = [...N[n].sinks].sort((a, b) => Math.abs(a.x - ax) + Math.abs(a.y - ay) - Math.abs(b.x - ax) - Math.abs(b.y - ay)), todo = rl ? [N[n].src, ...sinks] : sinks;
    for (const e of todo) { const [x, y] = out(e), o = N[n].src; if (e !== o && Math.abs(e.x - o.x) + Math.abs(e.y - o.y) < 2 && DX[e.side] === -DX[o.side] && DY[e.side] === -DY[o.side]) continue; // изводите опират един в друг
      const path = link(x, y, e.side, k, tree); if (!path) { bad.push(e); continue; }
      segs.push(path); if (!rl || e === N[n].src) path.forEach(c => tree.add(c)); mark(path, k); } // при шина клоновете тръгват само от нея
    if (bad.length) fail.push([n, bad]);
    // отсечки -> броене на съседи за точките на свързване
    const deg = {}, E = new Set(); for (const s of [...segs, ...[N[n].src, ...sinks.filter(e => !bad.includes(e))].map(e => [id(e.x, e.y), id(...out(e))])]) for (let i = 1; i < s.length; i++) { const a = Math.min(s[i], s[i - 1]), b = Math.max(s[i], s[i - 1]); if (!E.has(a + ',' + b)) { E.add(a + ',' + b); deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; } }
    const pt = c => [c % W + x0, (c / W | 0) + y0], lines = segs.map(s => s.map(pt)), stubs = [N[n].src, ...sinks.filter(e => !bad.includes(e))].map(e => [[e.x, e.y], out(e)]);
    wires[n] = { paths: [...lines, ...stubs], dots: Object.keys(deg).filter(c => deg[c] > 2).map(c => pt(+c)), opt: opt[n] };
  }
  const tg = [...ind]; // етикети вместо проводници
  for (const n of names) { if (tagged.has(n)) { tg.push({ n, e: N[n].src, src: 1 }); N[n].sinks.forEach(e => tg.push({ n, e })); } }
  for (const [n, b] of fail) { tg.push({ n, e: N[n].src, src: 1, extra: 1 }); b.forEach(e => tg.push({ n, e })); }
  let bx0 = x0 + M, by0 = y0 + M, bx1 = x1 - M, by1 = y1 - M;
  for (const w of Object.values(wires)) for (const s of w.paths) for (const [x, y] of s) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  if (lit.some(e => e.v && pwr(e.p) && !e.p.nc)) by0 -= 3; // място за +Ecc
  return { wires, tags: tg, lit, box: [bx0, by0, bx1, by1], fail: fail.length };
}

const pretty = id => String(id).replace(/^n(?=[A-Z])/, '~').replace(/^([A-Z]\d*)n$/, '~$1');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// "~Q0" -> надчертано Q с долен индекс
function label(s, x, y, cls = '', anchor = 'middle') {
  const t = pretty(String(s)), low = t[0] === '~', b = low ? t.slice(1) : t, m = b.match(/^([A-Za-zА-я_]{1,4}?)(\d{1,2})([+−-]?)$/);
  const body = m ? `${low ? `<tspan class="ov">${esc(m[1])}</tspan>` : esc(m[1])}<tspan dy="2.5" font-size=".74em">${m[2]}</tspan>${m[3] ? `<tspan dy="-2.5">${m[3]}</tspan>` : ''}` : esc(b);
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}${low && !m ? ' ov' : ''}">${body}</text>`;
}
const html = s => esc(s).replace(/~([A-Za-zА-я]+[₀-₉0-9]*(?:[+−])?)/g, '<span class="ov">$1</span>').replace(/([A-Za-zА-я])_([A-Za-z0-9]+)/g, '$1<sub>$2</sub>');
const nameOf = p => pretty(p.l || p.id);
const plain = s => { const t = pretty(String(s)); return t[0] === '~' ? t.slice(1) + '\u0305' : t; };

// -dm: вторият символ на И-НЕ, ИЛИ-НЕ и НЕ (кръгчета на входовете, теорема на Де Морган)
function gateBody(p, style, X, Y) {
  const dm = p.dm; if (dm) p = { ...p, t: { NAND: 'OR', NOR: 'AND', NOT: 'BUF' }[p.t] };
  const T = TYPES[p.t], R = [], H = 20 * p.n, cy = Y + H / 2, one = p.n === 1, or = /OR/.test(p.t), xor = /^XN?OR$/.test(p.t), l = X + 8, r = X + 50, tri = /^(NOT|BUF|OC)$/.test(p.t), e = one && !tri ? 5 : -1, t = Y - e, b = Y + H + e; // И/ИЛИ с един вход е малко по-високо, за да личи символът
  if (tri && style !== 'iec') R.push(`<path class="body" d="M${X + 10} ${cy - 13}L${X + 42} ${cy}L${X + 10} ${cy + 13}Z"/><path class="ln" d="M${X} ${cy}h10M${X + 42} ${cy}H${X + 60}"/>`);
  else {
    const ry = Math.min((b - t) / 2, 30);
    if (style === 'iec') R.push(`<rect class="body" x="${l}" y="${one ? cy - 14 : t}" width="42" height="${one ? 28 : H - 2}"/>`);
    else if (style === 'ansi' && or) { R.push(`<path class="body" d="M${l} ${t}h10Q${r - 10} ${t + 1} ${r} ${cy}Q${r - 10} ${b - 1} ${l + 10} ${b}h-10Q${l + 11} ${cy} ${l} ${t}Z"/>`); if (xor) R.push(`<path class="ln" d="M${l - 5} ${t}Q${l + 6} ${cy} ${l - 5} ${b}"/>`); }
    else { R.push(`<path class="body" d="M${l} ${t}H${l + 20}A22 ${ry} 0 0 1 ${r} ${t + ry}V${b - ry}A22 ${ry} 0 0 1 ${l + 20} ${b}H${l}Z"/>`); if (xor) R.push(`<g class="ln"><circle cx="${l + 21}" cy="${cy}" r="8"/><path d="M${l + 13} ${cy}h16M${l + 21} ${cy - 8}v16"/></g>`); }
    for (let k = 0; k < p.n; k++) { const y = Y + 10 + 20 * k, q = Math.max(t + ry - y, y - b + ry, 0) / ry; // при ИЛИ входовете стигат до дъгата, както в учебника
      R.push(`<path class="ln" d="M${X} ${y}H${style === 'book' && or && !xor ? (l + 20 + 22 * Math.sqrt(1 - q * q)).toFixed(1) : l + (style === 'ansi' && or ? 9 * (1 - Math.abs(y - cy) / (H / 2)) : 0)}"/>`); }
    R.push(`<path class="ln" d="M${r} ${cy}H${X + 60}"/>`);
  }
  if (p.sh) R.push(`<path class="ln" d="M${X + 19} ${cy + 6}h9v-12h7m-3 0h-9v12"/>`);
  if (p.t === 'OC') R.push(`<text class="bt" x="${X + 24}" y="${cy + 26}">OC</text>`);
  if (dm) for (let k = 0; k < p.n; k++) R.push(`<circle class="bub" cx="${tri && style !== 'iec' ? X + 5.5 : X + 3.5}" cy="${Y + 10 + 20 * k}" r="4.5"/>`);
  if (T.neg) R.push(`<circle class="bub" cx="${tri && style !== 'iec' ? X + 46.5 : X + 54.5}" cy="${cy}" r="4.5"/>`);
  return R.join('');
}
function sw(p, X, Y) { // буфер с три състояния и ключ
  const y = Y + 10, dn = (p.t === 'KEY') !== !!p.flip;
  if (p.t === 'KEY') return `<path class="ln" d="M${X} ${y}h12M${X + 48} ${y}h12"/><circle class="bub" cx="${X + 16}" cy="${y}" r="4"/><circle class="bub" cx="${X + 44}" cy="${y}" r="4"/><path class="ln lever" d="M${X + 20} ${y - 2}L${X + 46} ${y - 13}"/><path class="ln arr" d="M${X + 30} ${dn ? Y + 20 : Y}V${y - 3}m-3 5l3 -6l3 6"/>`;
  return `<path class="body" d="M${X + 14} ${y - 13}L${X + 46} ${y}L${X + 14} ${y + 13}Z"/><path class="ln" d="M${X} ${y}h${p.inv === 1 ? 5 : 14}M${X + 46} ${y}h14M${X + 30} ${dn ? Y + 20 : Y}V${dn ? y + 6.5 : y - 6.5}"/>${p.en0 ? `<circle class="bub" cx="${X + 30}" cy="${dn ? y + 11 : y - 11}" r="4"/>` : ''}${p.inv ? `<circle class="bub" cx="${X + (p.inv === 2 ? 50.5 : 9.5)}" cy="${y}" r="4.5"/>` : ''}`;
}
// MOS транзистор: гейт отляво, канал отвесно; -dir=d/u го завърта с гейта нагоре или надолу
function mos(p, X, Y) {
  const m = { d: `0 1 1 0 ${X} ${Y}`, u: `0 -1 1 0 ${X} ${Y + 40}` }[p.dir] || `1 0 0 1 ${X} ${Y}`, a = p.t === 'NM' ? 'M20 30l7 -4v8Z' : 'M29 30l-7 -4v8Z';
  return `<g transform="matrix(${m})"><path class="ln" d="M0 30H14M30 0V18H19M30 60V42H19M19 30H30V${p.t === 'NM' ? 42 : 18}"/><path class="ln mosg" d="M14 16V44M19 13V23M19 26V34M19 37V47"/><path class="arrow" d="${a}"/></g>${p.dir ? label(p.l || p.id, X + 47, Y + (p.dir === 'd' ? 12 : 38), 'nm', 'start') : label(p.l || p.id, X + 38, Y + 34, 'nm', 'start')}`;
}
function body(p, style) { // само чертежът на елемента, в единици * U
  const T = TYPES[p.t], { w, h } = size(p), X = p.x * U, Y = p.y * U, W = w * U, H = h * U, R = [];
  if (T.gate || T.sw) { // чертае се надясно, после се завърта
    const m = { l: `-1 0 0 1 ${2 * X + 60} 0`, d: `0 1 1 0 ${X - Y} ${Y - X}`, u: `0 -1 1 0 ${X - Y} ${X + Y + 60}` }[p.dir], g = T.sw ? sw(p, X, Y) : gateBody(p, style, X, Y);
    const mid = turn(p, 2.9, T.sw ? 1 : p.n).map(v => v * U), t = T.gate && style === 'iec' ? `<text class="gt" x="${mid[0]}" y="${mid[1] + 6}">${/^XN?OR$/.test(p.t) ? '=1' : p.n > 1 && /OR/.test(p.t) !== !!p.dm ? '≥1' : p.n === 1 ? '1' : '&amp;'}</text>` : '';
    return (m ? `<g transform="matrix(${m})">${g}</g>` : g) + t;
  }
  if (T.matrix) return matrix(p);
  if (DRAW[p.t]) return `<g transform="translate(${X} ${Y})">${DRAW[p.t](p, W, H)}</g>`;
  if (p.pl && isTr(p)) return mos(p, X, Y);
  if (p.t === 'BUS' && p.pl) { const a = pinList(p).map(q => pinXY(p, q).map(v => v * U)), y = Y + 10, xs = a.map(q => q[0]); return `<path class="join" d="M${Math.min(...xs)} ${y}H${Math.max(...xs)}${a.map(q => `M${q[0]} ${q[1]}V${y}`).join('')}"/><circle class="dot" cx="${a[0][0]}" cy="${y}" r="3.4"/>`; }
  if (p.t === 'BUS') { const a = pinList(p).map(q => [q.id, pinXY(p, q)[1] * U]), o = a.pop()[1], x = X + 20, ys = [...a.map(q => q[1]), o]; return `<path class="join" d="M${x} ${Math.min(...ys)}V${Math.max(...ys)}M${x} ${o}H${X + 40}${a.map(q => `M${X} ${q[1]}H${x}`).join('')}"/>${a.slice(1, -1).map(q => `<circle class="dot" cx="${x}" cy="${q[1]}" r="3.4"/>`).join('')}<circle class="dot" cx="${x}" cy="${o}" r="3.4"/>`; }
  R.push(`<rect class="body" x="${X}" y="${Y}" width="${W}" height="${H}" rx="3"/>`);
  if (/^[NP]M$/.test(p.t)) { const y = Y + 10; R.push(`<path class="ln" d="M${X + 22} ${y}h8l14 -7M${X + 46} ${y}h6"/>`); }
  for (const q of pinList(p)) {
    const [px, py] = pinXY(p, q).map(v => v * U), s = q.side, nm = (T.lab && T.lab[q.id]) || T.nm?.(q.id) || q.id.replace('_', '');
    if (q.low) R.push(`<circle class="bub" cx="${px + DX[s] * 4}" cy="${py + DY[s] * 4}" r="4"/>`);
    if (q.clk) R.push(`<path class="ln" d="${s === 'T' ? `M${px - 6} ${py}l6 8l6 -8` : `M${px} ${py - 6}l8 6l-8 6`}"/>`);
    if (T.show && (p.t !== 'SEG' || p.pl) || p.t === 'NUM') continue;
    if (p.bun && /^[A-D]$/.test(q.id)) { R.push(label(q.id, px + 5, py - 12 + 11 * 'ABCD'.indexOf(q.id), 'pn', 'start')); continue; }
    const o = q.clk ? 11 : 5; R.push(label(nm, px - DX[s] * o, py + (s === 'T' ? q.clk ? 21 : 13 : s === 'B' ? -5 : 4), 'pn', s === 'L' ? 'start' : s === 'R' ? 'end' : 'middle'));
  }
  const title = p.tt ? p.tt : p.t === 'NM' ? 'N' : p.t === 'PM' ? 'P' : T.sym || ({ SRL: 'SR', DL: 'D', DFF: '', JKFF: '', SRFF: '', TFF: 'T', DEC: 'DC', ENC: 'CD', MUX: 'MUX', MXB: '3×(8×1)', CMP: 'COMP', CLA: 'CLA', D7: '2/7', CNT: 'CT', C290: 'CT10', SHR: 'RG' })[p.t] || '';
  if (p.vt) R.push(`<text class="bt" transform="translate(${X + W / 2 + 4} ${Y + H / 2}) rotate(-90)">${p.vt}</text>`);
  else if (title && !/^(SRL|DL)$/.test(p.t)) R.push(`<text class="bt" x="${X + W / 2}" y="${Y + (/^[NP]M$/.test(p.t) ? 34 : p.t === 'TFF' && !p.s ? 16 : H / 2 + 4)}">${title}</text>`);
  return R.join('');
}
function matrix(p) {
  const X = p.x * U, Y = p.y * U, { w, h } = size(p), n = p.n, m = p.m, top = Y + (4 * n + 3) * U, R = [], col = (k, c) => X + 30 + 40 * k + 20 * c, ax = X + 40 * n + 20, oc = k => ax + 40 + 30 * k, rows = p.and.length;
  R.push(`<rect class="body" x="${X}" y="${Y}" width="${w * U}" height="${h * U}" rx="2"/>`);
  for (let k = 0; k < n; k++) { const y = Y + 30 + 40 * k; R.push(`<path class="ln thin" d="M${X} ${y}H${col(k, 0)}V${Y + h * U - 6}M${col(k, 0)} ${y - 12}V${y}M${col(k, 0)} ${y - 12}H${col(k, 1)}V${Y + h * U - 6}"/><circle class="dot" cx="${col(k, 0)}" cy="${y}" r="2.6"/><circle class="bub" cx="${col(k, 1)}" cy="${y + 2}" r="4"/>`); }
  for (let r = 0; r < rows; r++) { const y = top + 10 + 20 * r; R.push(`<path class="ln thin" data-row="${r}" d="M${col(0, 0) - 10} ${y}H${ax + 4}M${ax + 20} ${y}H${oc(m - 1) + 8}"/><path class="body" d="M${ax + 4} ${y - 7}h7a7 7 0 0 1 0 14h-7Z"/>`); }
  for (let k = 0; k < m; k++) { const y = Y + 20 + 30 * k; R.push(`<path class="ln thin" d="M${oc(k)} ${Y + h * U - 6}V${y}H${X + w * U}"/>`); }
  for (let r = 0; r < rows; r++) { const y = top + 10 + 20 * r;
    [...p.and[r]].forEach((c, k) => { for (const j of [0, 1]) { const on = c === '*' || c === (j ? '0' : '1'); R.push(`<g class="fuse${p.mode === 'prom' ? ' fix' : ''}" data-f="and,${r},${k},${j}"><circle class="hit" cx="${col(k, j)}" cy="${y}" r="9"/>${on ? `<path class="x" d="M${col(k, j) - 4} ${y - 4}l8 8m0 -8l-8 8"/>` : ''}</g>`); } });
    for (let k = 0; k < m; k++) if (p.mode !== 'pal' || p.or[r][k] === '1') R.push(`<g class="fuse${p.mode === 'pal' ? ' fix' : ''}" data-f="or,${r},${k}"><circle class="hit" cx="${oc(k)}" cy="${y}" r="9"/>${p.or[r][k] === '1' ? `<circle class="x" cx="${oc(k)}" cy="${y}" r="4"/>` : ''}</g>`); }
  return R.join('');
}
function fuse(p, spec) { // натиснат възел в матрицата; връща true при промяна
  const [f, r, k, j] = spec.split(',');
  if (f === 'or') { if (p.mode === 'pal') return false; const a = [...p.or[r]]; a[k] = a[k] === '1' ? '0' : '1'; p.or[r] = a.join(''); return true; }
  if (p.mode === 'prom') return false;
  const a = [...p.and[r]], c = a[k], t = c === '1' || c === '*', n = c === '0' || c === '*', T = j === '0' ? !t : t, N = j === '1' ? !n : n; a[k] = T && N ? '*' : T ? '1' : N ? '0' : '-'; p.and[r] = a.join(''); return true;
}

const bent = s => { // отсечки със заоблени завои
  const q = s.filter((c, i) => !i || i === s.length - 1 || !((s[i - 1][0] === c[0] && c[0] === s[i + 1][0]) || (s[i - 1][1] === c[1] && c[1] === s[i + 1][1]))).map(c => [c[0] * U, c[1] * U]);
  return 'M' + q[0].join(' ') + q.slice(1).map((c, i) => { const n = q[i + 2]; if (!n) return 'L' + c.join(' '); const p = q[i], to = (o, d) => { const l = Math.hypot(o[0] - c[0], o[1] - c[1]); return [+(c[0] + (o[0] - c[0]) / l * d).toFixed(1), +(c[1] + (o[1] - c[1]) / l * d).toFixed(1)]; }; return `L${to(p, 4).join(' ')}Q${c.join(' ')} ${to(n, 4).join(' ')}`; }).join('');
};
// прекъсната разделителна линия (w=0, "ляво|дясно"), рамка с надпис горе ("^надпис"), резистор и ключ
function note(t) {
  const x = t.x * U, y = t.y * U, tx = (a, b, s, k = 'middle') => `<text x="${a}" y="${b}" text-anchor="${k}">${esc(s)}</text>`;
  if (t.k === 'res') return `<g class="frame"><path class="ln" d="M${x} ${y}v14M${x} ${y + 54}V${t.y2 * U}"/><rect class="body" style="stroke-dasharray:none" x="${x - 7}" y="${y + 14}" width="14" height="40"/><circle class="dot" cx="${x}" cy="${t.y2 * U}" r="3.4"/>${tx(x, y - 5, t.l)}</g>`;
  if (t.pts) { const d = 'M' + t.pts.map(q => q.map(v => +(v * U).toFixed(1)).join(' ')).join('L'); return t.k === 'pn' || t.k === 'ps' ? `<path class="ln"${t.k === 'ps' ? ' stroke-dasharray="4 4"' : ''} d="${d}"/>` : `<g class="v${t.k[1]}"><path class="wire" d="${d}"/></g>`; }
  if (OVER[t.k]) return '<g></g>';
  if (t.k === 'key') return `<g class="frame"><circle class="bub" cx="${x}" cy="${y}" r="4"/><path class="ln" d="M${x - 4} ${y}h-14v12M${x - 26} ${y + 12}h16M${x + 3} ${y - 3}L${x + 24} ${y - 22}"/></g>`;
  if (!t.w) { const [a, b = ''] = t.l.split('|'); return `<g class="frame"><path d="M${x} ${y}v${t.h * U}"/>${tx(x - 12, y + 6, a, 'end')}${tx(x + 12, y + 6, b, 'start')}</g>`; }
  return t.l[0] === '^' ? `<g class="frame"><rect x="${x}" y="${y}" width="${t.w * U}" height="${t.h * U}" rx="4"/>${tx(x + 4, y - 7, t.l.slice(1), 'start')}</g>` : '';
}
// елементи, които само се рисуват върху готовите проводници: "& rv x y R₁"
const OVER = {
  rv: (x, y, l) => `<rect class="body" x="${x - 7}" y="${y - 20}" width="14" height="40"/>${l && label(l, x + 13, y + 5, 'nm', 'start')}`,
  rh: (x, y, l) => `<rect class="body" x="${x - 17}" y="${y - 7}" width="34" height="14"/>${l && label(l, x, y - 12, 'nm')}`,
  di: (x, y, l) => `<path class="body" d="M${x - 10} ${y - 9}h20l-10 17Z"/><path class="ln mosg" d="M${x - 11} ${y + 8}h22"/>${l && label(l, x - 16, y + 5, 'nm', 'end')}`,
  cs: (x, y) => `<circle class="body" cx="${x}" cy="${y}" r="11"/><path class="ln" d="M${x} ${y - 7}V${y + 6}m-4 -6l4 6l4 -6"/>`,
  tm: (x, y, l) => `<circle class="bub" cx="${x}" cy="${y}" r="5"/>${l && label(l, x, y - 11, 'nm')}`,
  dn: (x, y) => `<circle style="fill:var(--ink)" cx="${x}" cy="${y}" r="3.4"/>`,
  dot: (x, y) => `<circle class="nd" cx="${x}" cy="${y}" r="3.4"/>`,
  up: (x, y, l) => `<g class="v1 lit"><path class="wire" d="M${x - 5} ${y + 7}l5 -7l5 7"/>${l && `<text x="${x}" y="${y - 6}" text-anchor="middle">${l}</text>`}</g>`,
  ecc: (x, y, l) => `<g class="v1 lit"><path class="wire" d="M${x - 7} ${y - 5}l7 5l-7 5"/><text x="${x + 6}" y="${y + 5}">${l}</text></g>`,
  gnd: (x, y) => `<path class="ln mosg" d="M${x - 10} ${y}h20"/>`,
  ar: (x, y, l) => `<path class="arrow" transform="translate(${x} ${y}) rotate(${{ r: 0, d: 90, l: 180, u: 270 }[l]})" d="M0 0l-9 -4v8Z"/>`,
  sl: (x, y, l) => `<path class="ln" d="M${x - 4} ${y + 7}l8 -14"/>${label(l, x - 2, y - 11, 'pn')}`,
  tx: (x, y, l) => label(l, x, y, 'nm').replace(/\^(.)/, '<tspan dy="3" font-size=".74em">$1</tspan>'),
};
const over = t => OVER[t.k] ? `<g class="over">${OVER[t.k](t.x * U, t.y * U, (t.l || '').replace(/_/g, ' '))}</g>` : '';
// символи с нестандартна форма; координатите са спрямо горния ляв ъгъл
const ln = (d, c = 'ln') => `<path class="${c}" d="${d}"/>`;
const DRAW = {
  NPN: p => ln('M0 30H14M14 24L30 10V0M14 36L30 50V60') + ln('M14 15V45', 'ln mosg') + ln('M27 47.4L17.9 44.1L22.5 38.9Z', 'arrow') + label(p.l || p.id, 36, 34, 'nm', 'start'),
  PNP: p => `<circle class="body" cx="22" cy="30" r="19"/>` + ln('M0 30H14M14 24L30 10V0M14 36L30 50V60') + ln('M14 18V42', 'ln mosg') + ln('M17 21.4L26.1 18.1L21.5 12.9Z', 'arrow') + label(p.l || p.id, 46, 34, 'nm', 'start'),
  MEM: p => ln('M50 0V15M64 15L76 30H90M44 15L26 30H0') + `<path class="ln" stroke-dasharray="4 4" d="M52 15L26 70H0"/>` + ln('M28 15H72', 'ln mosg') + ln('M28 28.3L37.1 25.2L32.7 19.8Z', 'arrow') + label(p.l || p.id, 24, 10, 'nm', 'end'),
  MC: p => ln('M0 70H16M16 22L28 10H60M16 38L28 30H60M16 56L28 50H60M16 76L34 92V150') + ln('M16 12V88M24 150h20', 'ln mosg') + ln('M31 89.3L22 85.9L26.6 80.7Z', 'arrow') + label(p.l || p.id, 42, 84, 'nm', 'start'),
  DLY: (p, w, h) => p.coil ? ln('M0 30H14a6.5 7 0 0 1 13 0a6.5 7 0 0 1 13 0a6.5 7 0 0 1 13 0a6.5 7 0 0 1 13 0H80M40 42V56') + ln('M12 42H68M30 56h20', 'ln mosg') + label('DL', 40, 14, 'nm') : `<rect class="body" width="${w}" height="${h}" rx="3"/><text class="bt" x="${w / 2}" y="${h / 2 + 6}">τ</text>`,
  LED: () => ln('M10 0V60') + ln('M0 20H20L10 38Z', 'body led') + ln('M-1 38H21M26 24l9 -7m-5 0h5v5M28 33l9 -7m-5 0h5v5', 'ln'),
  LCD: () => ln('M10 126V112L24 104L30 88L44 78L48 62L62 54L66 38L80 30L86 12L104 3H124V126Z', 'body') + ln('M110 50H140M60 102V110H140M50 126V140') + `<path class="body lc" data-y="Yc" d="M90 28L100 16L110 28V72L100 84L90 72Z"/><path class="body lc" data-y="Yd" d="M28 92L40 82H80L92 92L80 102H40Z"/>`,
  TB4: p => ln('M0 10H14M46 10H60M30 25V20') + ln('M14 -5L46 10L14 25Z', 'body') + `<circle class="bub" cx="30" cy="21" r="4"/>` + label(p.id, 14, 38, 'nm'),
  BUS4: p => { const [a, b, c, o] = String(p.ks).split(',').map(k => 10 + 20 * k); return ln(`M0 ${a}H10V${o}H20M0 ${b}H10`, 'join') + `<path class="join" stroke-dasharray="14 7" d="M10 ${o}V${c}H0"/>`; },
};
class Schematic {
  constructor(host, { onPart, onWire, style = 'book' } = {}) { this.host = host; this.style = style; this.onPart = onPart; this.onWire = onWire; this.view = null; }
  draw(doc, tags) {
    this.doc = doc; const r = this.r = route(doc, tags), o = [], P = Object.values(doc.parts), lw = s => plain(s).length * 7.6 + 8;
    let [a, b, c, d] = r.box.map(v => v * U);
    for (const p of P) { if (DRAW[p.t]) c = Math.max(c, (p.x + size(p).w + 2) * U); if (/T:/.test(p.pl) && !TYPES[p.t].src && !TYPES[p.t].show) a = Math.min(a, p.x * U - 8 - lw(p.l || p.id)); if (p.t !== 'IN' && p.t !== 'OUT') continue; const s = pinList(p)[0].side, z = lw(nameOf(p)); if (s === 'R') a = Math.min(a, p.x * U + 8 - z - (p.clk ? 26 : 0)); else if (s === 'L') c = Math.max(c, p.x * U + 32 + z + (p.clk ? 26 : 0)); if (p.clk && s === 'B') b = Math.min(b, p.y * U - 18); }
    for (const t of doc.notes || []) { a = Math.min(a, t.x * U - (t.k === 'key' ? 30 : 0)); b = Math.min(b, t.y * U - (t.k || t.l[0] === '^' ? 12 : 0)); c = Math.max(c, (t.x + t.w) * U); d = Math.max(d, (t.y + t.h) * U + 18); }
    for (const t of r.tags) { const z = lw(t.n) + 18; if (t.e.side === 'L') a = Math.min(a, t.e.x * U - z); if (t.e.side === 'R') c = Math.max(c, t.e.x * U + z); }
    this.full = [a - 16, b - 26, c - a + 32, d - b + 46]; this.view = [...this.full];
    for (const t of doc.notes || []) o.push(note(t) || `<g class="frame"><rect x="${t.x * U}" y="${t.y * U}" width="${t.w * U}" height="${t.h * U}" rx="4"/>${t.l ? `<text x="${(t.x + t.w) * U}" y="${(t.y + t.h) * U + 16}" text-anchor="end">${esc(t.l)}</text>` : ''}</g>`);
    for (const n in r.wires) { const w = r.wires[n], path = w.paths.filter(s => s.length > 1).map(bent).join('');
      o.push(`<g class="net${doc.bus?.includes(n) ? ' busw' : ''}" data-n="${esc(n)}"><path class="hitw" d="${path}"/><path class="glow" d="${path}"/><path class="wire${w.opt ? ' opt' : ''}" d="${path}"/>${w.dots.map(q => `<circle class="dot" cx="${q[0] * U}" cy="${q[1] * U}" r="3.4"/>`).join('')}</g>`); }
    for (const t of r.tags) { const e = t.e, x = e.x * U, y = e.y * U, s = e.side, dx = DX[s] * 10, dy = DY[s] * 10, nm = t.n.replace(/\.Y$/, '').replace(/\.(Qn?)$/, (m, q) => '.' + q), f = nm.match(/^(\w+)\.Qn$/), g = nm.match(/^F(\d)\.Q$/), txt = t.as ? t.as : f ? '~' + f[1].replace('F', 'Q') : g ? 'Q' + g[1] : nm;
      o.push(`<g class="net tag" data-n="${esc(t.n)}"><path class="wire" d="M${x} ${y}l${dx} ${dy}"/>${s === 'L' || s === 'R' ? label(txt, x + dx * 1.3, y + 4, 'tg', s === 'L' ? 'end' : 'start') : label(txt, x, y + dy * 1.2 + (s === 'B' ? 10 : 0), 'tg')}</g>`); }
    for (const e of r.lit) { const x = e.x * U, y = e.y * U, s = e.side; if (e.p.nc) continue; if (pwr(e.p)) { o.push(`<g class="v${e.v} lit"><path class="wire" d="${e.v ? `M${x} ${y}v-14m-5 7l5 -7l5 7` : `M${x} ${y}v12m-10 0h20`}"/>${e.v ? `<text x="${x}" y="${y - 20}" text-anchor="middle">${e.p.vl || '+Ecc'}</text>` : ''}</g>`); continue; } o.push(`<g class="v${e.v} lit"><path class="wire" d="M${x} ${y}l${DX[s] * 10} ${DY[s] * 10}"/><text x="${x + DX[s] * 16}" y="${y + DY[s] * 18 + 4}" text-anchor="middle">${e.v}</text></g>`); }
    for (const p of P) o.push(this.part(p));
    for (const t of doc.notes || []) o.push(over(t));
    this.host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Схема">${o.join('')}</svg>`;
    this.svg = this.host.firstChild; this.svg.style.setProperty('--ar', (this.full[2] / this.full[3]).toFixed(3)); this.box();
    this.nets = {}; this.svg.querySelectorAll('.net').forEach(e => (this.nets[e.dataset.n] ??= []).push(e));
    this.parts = {}; this.svg.querySelectorAll('.part').forEach(e => this.parts[e.dataset.id] = e);
    this.val = {};
  }
  part(p) {
    const { w, h } = size(p), X = p.x * U, Y = p.y * U, T = TYPES[p.t]; let o = '', a = '';
    if (p.t === 'IN' || p.t === 'OUT') {
      const io = p.t === 'IN', side = pinList(p)[0].side, q = pinXY(p, pinList(p)[0]).map(v => v * U), dx = DX[side], dy = DY[side], c = [q[0] - dx * 14, q[1] - dy * 14], nm = nameOf(p), out = 16, tight = Object.values(this.doc?.parts || {}).some(o => o !== p && o.t === p.t && o.dir === p.dir && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 3); // съседни кръгчета през 2 единици
      o = `<path class="ln" d="M${q[0]} ${q[1]}l${-dx * 4} ${-dy * 4}"/>${io && !tight ? `<circle class="ring" cx="${c[0]}" cy="${c[1]}" r="14"/>` : ''}<circle class="lamp" cx="${c[0]}" cy="${c[1]}" r="${tight ? 9 : 10}"/><text class="iov" x="${c[0]}" y="${c[1] + 5}">0</text>`
        + (dy ? label(nm, c[0], c[1] - dy * out + (dy > 0 ? -5 : 14), 'nm') : label(nm, c[0] - dx * (out + 2), c[1] + 5, 'nm', dx > 0 ? 'end' : 'start')) + (p.clk ? `<path class="ln" d="M${c[0] + (dy ? -9 : dx < 0 ? 24 + plain(nm).length * 9 : -48 - plain(nm).length * 8)} ${c[1] + (dy ? -34 : 5)}h4v-9h7v9h4"/>` : '');
      if (io) a = ` tabindex="0" role="switch" aria-label="Вход ${esc(plain(nm))}"`;
    }
    else {
      o = body(p, this.style);
      if (p.t === 'NUM' || p.t === 'HEX') o += `<text class="hex" x="${X + (p.t === 'NUM' ? w * 5 - 4 : 36)}" y="${Y + h * 5 + 12}">0</text>`;
      if (p.t === 'NUM') { o += p.pl && p.pl[0] === 'T' ? label(nameOf(p), X + w * 5, Y + h * 10 + 16, 'nm') : label(nameOf(p), X + w * 5, Y - 7, 'nm'); a = ` tabindex="0" role="button" aria-label="Число ${esc(p.id)}: натисни за +1"`; }
      else if (p.t === 'SEG') { const s = (k, x, y, v) => `<path class="sg" data-s="${k}" d="M${X + x + (p.pl ? w * 5 - 55 : 0)} ${Y + y}l${v ? '0 44' : '34 0'}"/>`; o += s('a', 38, 22) + s('b', 76, 26, 1) + s('c', 76, 78, 1) + s('d', 38, 126) + s('e', 34, 78, 1) + s('f', 34, 26, 1) + s('g', 38, 74); }
      else if (p.t !== 'HEX' && p.t !== 'BUS' && !T.show && !DRAW[p.t] && !(p.pl && isTr(p))) o += T.gate || T.sw ? label(p.id, X + w * 5 - (p.dir ? 22 : 1), p.dir ? Y + 26 : Y - 6, 'gn id', p.dir ? 'end' : 'middle') : /T:/.test(p.pl) ? label(p.l || p.id, X - 4, Y - 5, 'gn', 'end') : label(p.l || p.id, X + w * 5, Y - (p.s ? 14 : 6), 'gn', p.s ? 'end' : 'middle');
      if (!a) a = ` tabindex="0" role="button" aria-label="${esc(T.name)} ${esc(plain(p.id))}"`;
    }
    return `<g class="part t-${p.t}${p.t === 'BUS4' ? ' busw' : ''}" data-id="${esc(p.id)}"${a}><rect class="hitp" x="${X - 4}" y="${Y - 6}" width="${w * U + 8}" height="${h * U + 12}"/>${o}</g>`;
  }
  box() { this.svg.setAttribute('viewBox', this.view.join(' ')); }
  zoom(f, cx = .5, cy = .5) { const v = this.view, w = Math.min(Math.max(v[2] * f, 160), this.full[2] * 3), k = w / v[2]; v[0] += v[2] * (1 - k) * cx; v[1] += v[3] * (1 - k) * cy; v[2] = w; v[3] *= k; this.box(); }
  fit() { this.view = [...this.full]; this.box(); }
  at(ev) { const m = this.svg.getScreenCTM().inverse(); return [ev.clientX * m.a + m.e, ev.clientY * m.d + m.f]; }
  net(n, v, hot) {
    if (this.val[n] === v && !hot) return; this.val[n] = v;
    for (const e of this.nets[n] || []) { e.classList.remove('v0', 'v1', 'v2', 'v3'); e.classList.add('v' + v); if (hot) { e.classList.remove('hot'); void e.getBoundingClientRect(); e.classList.add('hot'); } }
  }
  sync(eng) { // показания на входове, изходи и индикатори
    for (const n in eng.nets) this.net(n, eng.nets[n].v);
    for (const p of Object.values(this.doc.parts)) { const e = this.parts[p.id]; if (!e) continue;
      if (p.t === 'IN' || p.t === 'OUT') { const v = eng.val(p.id); if (e._v !== v) { e._v = v; e.classList.remove('v0', 'v1', 'v2', 'v3'); e.classList.add('v' + v); e.querySelector('.iov').textContent = '01XZ'[v]; if (p.t === 'IN') e.setAttribute('aria-checked', v === 1); } }
      else if (p.t === 'NUM' || p.t === 'HEX') { const b = pinList(p).map(q => p.t === 'NUM' ? eng.read(p.id + '.' + q.id) : eng.read(netOf(this.doc, p.in[q.id]))), n = num(b); e.querySelector('.hex').textContent = n === null ? '?' : n.toString(16).toUpperCase(); }
      else if (p.t === 'SEG') e.querySelectorAll('.sg').forEach(s => s.classList.toggle('on', (!p.en || eng.read(netOf(this.doc, p.in.EN)) === 1) && eng.read(netOf(this.doc, p.in[s.dataset.s])) === (p.ca ? 0 : 1)));
      else if (p.t === 'LCD') e.querySelectorAll('.lc').forEach(s => s.classList.toggle('on', eng.read(p.id + '.' + s.dataset.y) === 1));
      if (p.t === 'BUS' || p.t === 'KEY' || p.t === 'LED') { const v = eng.val(p.id), on = p.t === 'KEY' && eng.read(netOf(this.doc, p.in.EN)) === 1; if (e._v !== v + '' + on) { e._v = v + '' + on; if (p.t === 'KEY') e.classList.toggle('on', on); else { e.classList.remove('v0', 'v1', 'v2', 'v3'); e.classList.add('v' + v); } } }
      e.classList.toggle('stuck', p.stuck !== undefined && !p.hidden); }
  }
}
