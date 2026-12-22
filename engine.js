// Събитиен логически симулатор. Времето е в наносекунди.
// Стойности: 0, 1, X = неизвестно, Z = висок импеданс.
const X = 2, Z = 3;
const inv = v => v === 0 ? 1 : v === 1 ? 0 : X;
const andN = a => a.includes(0) ? 0 : a.every(v => v === 1) ? 1 : X;
const orN = a => a.includes(1) ? 1 : a.every(v => v === 0) ? 0 : X;
const xorN = a => a.some(v => v > 1) ? X : a.reduce((x, y) => x ^ y, 0);
const num = b => b.some(v => v > 1) ? null : b.reduce((s, v, i) => s | v << i, 0); // b[0] е младшият
const bits = (n, k) => Array.from({ length: k }, (_, i) => n === null ? X : n >> i & 1);
const range = n => Array.from({ length: n }, (_, i) => i);
const pick = (i, p, n) => range(n).map(k => i[p + k]);
const put = (p, vals, f = v => v) => Object.fromEntries(vals.map((v, k) => [p + k, f(v)]));

// Изводи: "D,,>C,~R" -> празно = празен ред, > = динамичен вход, ~ = активна 0
const names = (p, n, pre = '') => range(n).map(k => pre + p + k).join(',');
const ff = (left, next) => ({
  pins: p => ({ L: left.replace('>C', p.fall ? '~>C' : '>C'), R: 'Q,,~Qn', T: p.s ? '~S_' : '', B: p.r ? '~R_' : '' }), w: 7, td: 20, seq: 1,
  eval(i, s, p, ctx) {
    const c = p.fall ? inv(i.C) : i.C, edge = s.c === 0 && c === 1; s.c = c;
    if (p.s && i.S_ === 0 && p.r && i.R_ === 0) { s.q = 1; return { Q: 1, Qn: 1 }; }
    if (p.s && i.S_ === 0) s.q = 1; else if (p.r && i.R_ === 0) s.q = 0;
    else if (edge && !ctx.init) { ctx.setup(); s.q = next(i, s.q, ctx); }
    return { Q: s.q, Qn: inv(s.q) };
  },
});
const jkNext = (i, q) => i.J === 1 && i.K === 1 ? inv(q) : i.J === 1 && i.K === 0 ? 1 : i.J === 0 && i.K === 1 ? 0 : i.J === 0 && i.K === 0 ? q : X;
const srNext = (i, q, ctx) => i.S === 1 && i.R === 1 ? ctx.coin('S=R=1') : i.S === 1 ? 1 : i.R === 1 ? 0 : i.S > 1 || i.R > 1 ? X : q;
const gate = (fn, name, neg) => ({ gate: 1, neg, name, td: 10, eval: i => ({ Y: neg ? inv(fn(i.a)) : fn(i.a) }) });

const SEG = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011', '1110111', '0011111', '1001110', '0111101', '1001111', '1000111'];

const TYPES = {
  IN: { name: 'Вход', src: 1 }, OUT: { name: 'Изход' },
  NUM: { name: 'Число (HEX)', src: 1, pins: p => ({ L: '', R: names('', 4), T: '', B: '' }), w: 6 },
  HEX: { name: 'HEX индикатор', pins: () => ({ L: names('', 4), R: '', T: '', B: '' }), w: 7, show: 1 },
  SEG: { name: '7-сегментен индикатор', pins: p => ({ L: 'a,b,c,d,e,f,g' + (p.en ? ',,EN' : ''), R: '', T: '', B: '' }), w: 10, show: 1 },
  AND: gate(andN, 'И'), NAND: gate(andN, 'И-НЕ', 1), OR: gate(orN, 'ИЛИ'), NOR: gate(orN, 'ИЛИ-НЕ', 1),
  XOR: gate(xorN, 'Изключващо ИЛИ'), XNOR: gate(xorN, 'Изключващо ИЛИ-НЕ', 1),
  NOT: gate(a => a[0] > 1 ? X : a[0], 'НЕ (инвертор)', 1), BUF: gate(a => a[0] > 1 ? X : a[0], 'Буфер'),
  TRI: { name: 'Буфер с три състояния', sw: 1, td: 10, eval: (i, s, p) => ({ Y: i.EN === (p.en0 ? 1 : 0) ? Z : i.EN < 2 ? (i.A > 1 ? X : p.inv ? inv(i.A) : i.A) : X }) },
  OC: { ...gate(a => a[0], 'Буфер с отворен колектор'), eval: i => ({ Y: i.a[0] === 0 ? 0 : i.a[0] === 1 ? Z : X }) },
  BUS: { name: 'Обща шина', td: 1, w: 4, pins: p => ({ L: names('a', p.n || 2), R: 'Y', T: '', B: '' }),
    eval: (i, s, p) => { const a = pick(i, 'a', p.n || 2).filter(v => v !== Z); return { Y: !a.length ? p.pull ?? Z : a.every(v => v === a[0]) ? a[0] : X }; } },
  KEY: { name: 'Ключ', td: 5, sw: 1, eval: i => ({ Y: i.EN === 1 ? i.A : i.EN === 0 ? Z : X }) },

  NM: { name: 'N-канален MOS транзистор', td: 5, w: 7, pins: () => ({ L: 'A,G', R: 'Y', T: '', B: '' }), eval: i => ({ Y: i.G === 1 ? i.A : i.G === 0 ? Z : X }) },
  // биполярни транзистори като ключове: G е базата, A идва от захранване или маса, Y е колекторът, E е емитерът на фазоразделителя
  NPN: { name: 'NPN транзистор', td: 5, w: 4, h: 6, pins: () => ({ L: ',G,A', R: 'Y,E', T: '', B: '' }), eval: i => ({ Y: i.G === 1 ? i.A ?? 0 : i.G === 0 ? Z : X, E: i.G === 1 ? 1 : i.G === 0 ? Z : X }) },
  PNP: { name: 'PNP транзистор', td: 5, w: 4, h: 6, pins: () => ({ L: ',G,A', R: 'Y', T: '', B: '' }), eval: i => ({ Y: i.G === 0 ? i.A : i.G === 1 ? Z : X }) },
  MEM: { name: 'Многоемитерен транзистор', td: 5, w: 9, pins: () => ({ L: ',E0,,E1', R: ',Y', T: '', B: '' }), eval: i => ({ Y: andN([i.E0, i.E1]) }) },
  MC: { name: 'Транзистор с три колектора', td: 5, w: 6, pins: () => ({ L: ',,,G', R: 'Y1,Y2,Y3', T: '', B: '' }), eval: i => ({ Y1: inv(i.G), Y2: inv(i.G), Y3: inv(i.G) }) },
  DLY: { name: 'Закъснителен елемент', td: 100, w: 7, pins: () => ({ L: ',A', R: ',Y', T: '', B: '' }), eval: i => ({ Y: i.A > 1 ? X : i.A }) },
  LED: { name: 'Светодиод', td: 1, w: 2, h: 6, pins: () => ({ L: 'A,K', R: 'Y', T: '', B: '' }), eval: i => ({ Y: +(i.A === 1 && i.K === 0) }) },
  LCD: { name: 'Течнокристален индикатор', td: 1, w: 14, h: 14, pins: () => ({ L: 'c,d,f', R: 'Yc,Yd', T: '', B: '' }), eval: i => ({ Yc: xorN([i.c, i.f]), Yd: xorN([i.d, i.f]) }) },
  TB4: { name: '4-разреден буфер с три състояния', td: 10, w: 6, bun: 1, pins: () => ({ L: names('A', 4), R: names('Y', 4), T: '', B: '~EN' }), eval: i => put('Y', pick(i, 'A', 4), v => i.EN === 0 ? v : i.EN === 1 ? Z : X) },
  BUS4: { name: '4-разредна магистрала', td: 1, w: 2, bun: 1, pins: () => ({ L: ['a', 'b', 'c'].map(k => names(k, 4)).join(','), R: names('Y', 4), T: '', B: '' }), eval: i => put('Y', range(4), k => { const a = ['a', 'b', 'c'].map(c => i[c + k]).filter(v => v !== Z); return !a.length ? Z : a.every(v => v === a[0]) ? a[0] : X; }) },
  RG4: { name: '4-разреден паралелен регистър', td: 20, seq: 1, w: 14, h: 6, nm: s => s[0], pins: () => ({ L: 'E,D0,D1,D2,D3', R: names('Q', 4), T: '', B: '' }), eval(i, s) { if (i.E === 1) s.m = pick(i, 'D', 4); return put('Q', s.m || [0, 0, 0, 0]); } },
  PM: { name: 'P-канален MOS транзистор', td: 5, w: 7, pins: () => ({ L: 'A,~G', R: 'Y', T: '', B: '' }), eval: i => ({ Y: i.G === 0 ? i.A : i.G === 1 ? Z : X }) },

  SRL: { name: 'SR-тригер', td: 20, seq: 1, w: 7, pins: p => ({ L: p.e === 0 ? 'S,,R' : 'S,E,R', R: 'Q,,~Qn', T: '', B: '' }),
    eval(i, s, p, ctx) {
      const e = p.e === 0 ? 1 : i.E;
      if (e > 1) s.q = X; else if (e === 1) {
        if (i.S === 1 && i.R === 1) { s.bad = 1; return { Q: 1, Qn: 1 }; }
        if (i.S > 1 || i.R > 1) s.q = X; else if (i.S === 1) s.q = 1; else if (i.R === 1) s.q = 0; else if (s.bad) s.q = ctx.coin('излизане от S=R=1');
      } else if (s.bad) s.q = ctx.coin('излизане от S=R=1');
      s.bad = 0; return { Q: s.q, Qn: inv(s.q) };
    } },
  DL: { name: 'Разрешаван D-тригер', td: 20, seq: 1, w: 7, pins: p => ({ L: 'D,,E', R: 'Q,,~Qn', T: '', B: p.r ? '~R_' : '' }),
    eval(i, s, p) { if (p.r && i.R_ === 0) s.q = 0; else if (i.E === 1) s.q = i.D > 1 ? X : i.D; else if (i.E > 1) s.q = X; return { Q: s.q, Qn: inv(s.q) }; } },
  DFF: { name: 'D-тригер', ...ff('D,,>C', (i, q) => i.D > 1 ? X : i.D) },
  JKFF: { name: 'JK-тригер', ...ff('J,>C,K', jkNext) },
  SRFF: { name: 'SR-тригер по фронт', ...ff('S,>C,R', srNext) },
  TFF: { name: 'T-тригер', ...ff(',>C,', (i, q) => inv(q)) },

  DEC: { name: 'Дешифратор', td: 25, w: 9, pins: p => ({ L: names('A', p.n) + (p.g ? ',,' + p.g : ''), R: names('Y', p.m || 1 << p.n, p.low ? '~' : ''), T: '', B: '' }),
    eval(i, s, p) {
      const m = p.m || 1 << p.n, on = p.g ? andN(p.g.split(',').map(g => g[0] === '~' ? inv(i[g.slice(1)]) : i[g])) : 1, k = num(pick(i, 'A', p.n));
      return put('Y', range(m).map(j => on === 0 ? 0 : k !== null && k !== j ? 0 : k === null || on > 1 ? X : 1), v => p.low ? inv(v) : v);
    } },
  ENC: { name: "Приоритетен шифратор '148", td: 30, w: 10, pins: () => ({ L: names('I', 8, '~') + ',~EI', R: '~A0,~A1,~A2,,~GS,~EO', T: '', B: '' }),
    eval(i) {
      if (i.EI === 1) return { A0: 1, A1: 1, A2: 1, GS: 1, EO: 1 };
      const a = pick(i, 'I', 8); if (i.EI > 1 || a.some(v => v > 1)) return { A0: X, A1: X, A2: X, GS: X, EO: X };
      const k = a.lastIndexOf(0); if (k < 0) return { A0: 1, A1: 1, A2: 1, GS: 1, EO: 0 };
      return { ...put('A', bits(7 - k, 3)), GS: 0, EO: 1 };
    } },
  MUX: { name: 'Мултиплексор', td: 25, w: 9, pins: p => ({ L: names('X', 1 << p.n) + ',,' + names('A', p.n) + (p.en ? ',~E' : ''), R: 'Y' + (p.qn ? ',~Yn' : ''), T: '', B: '' }),
    eval(i, s, p) { const k = num(pick(i, 'A', p.n)), off = p.en ? i.E : 0, y = off === 1 ? 0 : k === null || off > 1 ? X : i['X' + k] > 1 ? X : i['X' + k] ?? 0; return { Y: y, Yn: inv(y) }; } },
  MXB: { name: 'Магистрален мултиплексор 3×(8×1)', td: 25, w: 9, pins: () => ({ L: range(8).flatMap(k => range(3).map(j => `q${7 - k}${j}`)).join(',') + ',A0,A1,A2', R: 'Y0,Y1,Y2', T: '', B: '' }), nm: id => id[0] === 'q' ? 'X' + id[1] : 0,
    eval(i) { const k = num(pick(i, 'A', 3)); return put('Y', range(3).map(j => k === null ? X : i[`q${k}${j}`] ?? 1)); } },
  CMP: { name: "4-разреден компаратор '85", td: 30, w: 10, pins: () => ({ L: names('a', 4) + ',' + names('b', 4) + ',,L,E,G', R: 'YL,YE,YG', T: '', B: '' }), lab: { L: 'A<B', E: 'A=B', G: 'A>B', YL: 'A<B', YE: 'A=B', YG: 'A>B' },
    eval(i) {
      const a = num(pick(i, 'a', 4)), b = num(pick(i, 'b', 4)); if (a === null || b === null) return { YL: X, YE: X, YG: X };
      if (a > b) return { YL: 0, YE: 0, YG: 1 }; if (a < b) return { YL: 1, YE: 0, YG: 0 };
      if (i.E === 1) return { YL: 0, YE: 1, YG: 0 }; if ([i.L, i.E, i.G].some(v => v > 1)) return { YL: X, YE: X, YG: X };
      return i.L && i.G ? { YL: 0, YE: 0, YG: 0 } : !i.L && !i.G ? { YL: 1, YE: 0, YG: 1 } : { YL: i.L, YE: 0, YG: i.G };
    } },
  FA: { name: 'Пълен суматор', td: 20, w: 8, sym: 'Σ', pins: p => ({ L: 'a,b,ci', R: p.pg ? 's,p,g' : 's,,co', T: '', B: '' }),
    eval: i => ({ s: xorN([i.a, i.b, i.ci]), co: orN([andN([i.a, i.b]), andN([i.a, i.ci]), andN([i.b, i.ci])]), p: xorN([i.a, i.b]), g: andN([i.a, i.b]) }) },
  ADD: { name: "4-разреден суматор '283", td: 30, w: 9, sym: 'Σ', pins: () => ({ L: names('a', 4) + ',' + names('b', 4) + ',ci', R: names('s', 4) + ',,co', T: '', B: '' }),
    eval(i) { const a = num(pick(i, 'a', 4)), b = num(pick(i, 'b', 4)), n = a === null || b === null || i.ci > 1 ? null : a + b + i.ci, r = bits(n, 5); return { ...put('s', r.slice(0, 4)), co: r[4] }; } },
  CLA: { name: 'Схема за бърз пренос', td: 20, w: 10, pins: () => ({ L: 'c0,p0,g0,p1,g1,p2,g2,p3,g3', R: 'c1,c2,c3,,G,P', T: '', B: '' }),
    eval(i) { const c = [i.c0]; for (const k of range(4)) c.push(orN([i['g' + k], andN([i['p' + k], c[k]])]));
      return { c1: c[1], c2: c[2], c3: c[3], P: andN([i.p0, i.p1, i.p2, i.p3]), G: orN([i.g3, andN([i.p3, i.g2]), andN([i.p3, i.p2, i.g1]), andN([i.p3, i.p2, i.p1, i.g0])]) }; } },
  // -low: изходи с активна 0 (общ анод); -ah: гасенето е с активна 1
  D7: { name: 'Преобразувател за 7 сегмента', td: 30, w: 9, seq: 1, pins: () => ({ L: 'A,B,C,D,,~E,~RBI', R: 'a,b,c,d,e,f,g,~RBO', T: '', B: '' }),
    eval(i, s, p) {
      if (!i.E) s.q = num([i.A, i.B, i.C, i.D]);
      const off = s.q === 0 && i.RBI === (p.ah ? 1 : 0), t = i.LT === 0 ? '1111111' : s.q === null || s.q > 15 ? null : off ? '0000000' : SEG[s.q];
      return { ...Object.fromEntries([...'abcdefg'].map((k, j) => [k, t ? +t[j] ^ (p.low ? 1 : 0) : X])), RBO: +(off === !!p.ah) };
    } },
  // Универсален 4-разреден брояч: kind 161 (асинхр. MR), 163 (синхр. SR), 193 (реверсивен), 393 (асинхронен), CE (прост синхронен)
  CNT: { name: 'Брояч', td: 25, w: 11, seq: 1, pins: p => ({ T: '', B: '',
      L: { 161: 'CEP,CET,>C,~PE,D0,D1,D2,D3,~MR', 163: 'CEP,CET,>C,~PE,D0,D1,D2,D3,~SR', 193: '>C+,>C-,~L,D0,D1,D2,D3,MR', 393: '~>C,MR', CE: 'CE,>C' }[p.kind],
      R: { 161: 'Q0,Q1,Q2,Q3,TC', 163: 'Q0,Q1,Q2,Q3,TC', 193: 'Q0,Q1,Q2,Q3,~TC+,~TC-', 393: 'Q0,Q1,Q2,Q3', CE: 'Q0,Q1,Q2,Q3,TC' }[p.kind] }),
    eval(i, s, p, ctx) {
      const k = p.kind, d = () => num(pick(i, 'D', 4)), rise = (pin, v) => { const e = s[pin] === 0 && v === 1; s[pin] = v; return e && !ctx.init; };
      if (k === 193) {
        const up = rise('u', i['C+']), dn = rise('d', i['C-']);
        if (i.MR === 1) s.q = 0; else if (i.L === 0) s.q = d(); else if (up && i['C-'] === 1) s.q = s.q + 1 & 15; else if (dn && i['C+'] === 1) s.q = s.q + 15 & 15;
        return { ...put('Q', bits(s.q, 4)), 'TC+': +!(s.q === 15 && i['C+'] === 0), 'TC-': +!(s.q === 0 && i['C-'] === 0) };
      }
      const e = rise('c', k === 393 ? inv(i.C) : i.C);
      if (k === 393) { if (i.MR === 1) s.q = 0; else if (e) s.q = s.q + 1 & 15; return put('Q', bits(s.q, 4)); }
      const ce = k === 'CE' ? i.CE : andN([i.CEP, i.CET]);
      if (k === 161 && i.MR === 0) s.q = 0;
      else if (e) { ctx.setup(); if (k === 163 && i.SR === 0) s.q = 0; else if (k !== 'CE' && i.PE === 0) s.q = d(); else if (ce === 1) s.q = s.q + 1 & 15; }
      return { ...put('Q', bits(s.q, 4)), TC: andN([+(s.q === 15), k === 'CE' ? i.CE : i.CET]) };
    } },
  C290: { name: "Брояч '290", td: 25, w: 10, seq: 1, pins: () => ({ L: '~>C1,~>C2,MR1,MR2,S1,S2', R: 'Q0,Q1,Q2,Q3', T: '', B: '' }),
    eval(i, s, p, ctx) {
      s.a ??= 0; const f = (k, v) => { const e = s[k] === 1 && v === 0; s[k] = v; return e && !ctx.init; }, e1 = f('c1', i.C1), e2 = f('c2', i.C2);
      if (i.S1 && i.S2) { s.a = 1; s.q = 4; } else if (i.MR1 && i.MR2) { s.a = 0; s.q = 0; } else { if (e1) s.a ^= 1; if (e2) s.q = (s.q + 1) % 5; }
      return { Q0: s.a, ...Object.fromEntries(bits(s.q, 3).map((v, k) => ['Q' + (k + 1), v])) };
    } },
  SHR: { name: 'Преместващ регистър', td: 25, w: 10, seq: 1, pins: p => ({ L: 'DS,>C', R: names('Q', p.n || 4), T: '', B: '' }),
    eval(i, s, p, ctx) { const n = p.n || 4, e = s.c === 0 && i.C === 1; s.c = i.C; if (e && !ctx.init) { ctx.setup(); s.q = i.DS > 1 ? 0 : (s.q << 1 | i.DS) & (1 << n) - 1; } return put('Q', bits(s.q, n)); } },
  // Програмируема матрица: and[r] = ред от n символа 1/0/- ; or[r] = битове по изходи
  PLA: { name: 'Програмируема матрица', td: 40, matrix: 1, eval(i, s, p) {
      const x = i.a, t = p.and.map(r => [...r].every(c => c === '*') ? 0 : andN([...r].map((c, k) => c === '-' ? 1 : c === '1' ? x[k] : c === '0' ? inv(x[k]) : 0)));
      return Object.fromEntries(range(p.m).map(k => ['F' + (k + 1), orN([0, ...t.filter((_, r) => p.or[r][k] === '1')])]));
    } },
};

// Посока на елемента: -dir=d надолу, u нагоре, l наляво. Местни координати: вход отляво, изход отдясно.
const SIDE = { r: { L: 'L', R: 'R', T: 'T', B: 'B' }, l: { L: 'R', R: 'L', T: 'T', B: 'B' }, d: { L: 'T', R: 'B', T: 'L', B: 'R' }, u: { L: 'B', R: 'T', T: 'L', B: 'R' } };
function pinList(p) { // -> [{id, side, k, low, clk}]
  const T = TYPES[p.t], S = SIDE[p.dir || 'r'];
  if (p.t === 'IN') return [{ id: 'Y', side: S.R, k: 0 }];
  if (p.t === 'OUT') return [{ id: 'a0', side: S.L, k: 0 }];
  if (T.gate) return [...range(p.n).map(k => ({ id: 'a' + k, side: S.L, k })), { id: 'Y', side: S.R, k: 0 }];
  if (T.sw) return [{ id: 'A', side: S.L, k: 0 }, { id: 'EN', side: S[(p.t === 'KEY') !== !!p.flip ? 'B' : 'T'], k: 0 }, { id: 'Y', side: S.R, k: 0 }];
  if (T.matrix) return [...range(p.n).map(k => ({ id: 'a' + k, side: 'L', k })), ...range(p.m).map(k => ({ id: 'F' + (k + 1), side: 'R', k }))];
  const d = p.pl ? Object.fromEntries(p.pl.split('|').map(s => [s[0], s.slice(2)])) : T.pins(p), out = []; // -pl=L:A,B|T:Y0,Y1 подрежда изводите както в учебника
  for (const side of 'LRTB') (d[side] ? d[side].split(',') : []).forEach((s, k) => {
    const id = s.replace(/^~?>?/, ''); if (id || side === 'L' && s) out.push({ id, side, k, low: s[0] === '~', clk: s.includes('>') });
  });
  if (p.bun || T.bun) { const f = {}, ks = p.ks && String(p.ks).split(','); for (const q of out) { const g = /^[A-D]$/.test(q.id) ? '4' : q.id.replace(/\d$/, ''); q.k = f[g] ??= ks ? +ks[Object.keys(f).length] : q.k; } } // 4 извода в една точка: линията „/4“
  return out.filter(q => q.id !== '');
}
const isOut = (p, q) => { const T = TYPES[p.t]; if (T.src) return true; if (p.t === 'OUT' || T.show) return false; if (T.gate || T.sw) return q.id === 'Y'; if (!p.pl) return q.side === 'R'; return T.pins(p).R.split(',').some(s => s.replace(/^~?>?/, '') === q.id); };

// "G1 NAND 10 2 S Q" / "F DFF 9 3 D=x C=C -r -fall" -> обект
function parse(text) {
  const doc = { parts: {}, rails: [], notes: [], bus: [] };
  for (const line of text.split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#')) {
    if (line[0] === '@') { const [n, ...q] = line.slice(1).split(/\s+/), [net, opt] = n.split(':'); doc.rails.push({ net, opt, pts: q.map(s => s.split(',').map(Number)) }); continue; } // "@X0 5,4 5,60" линия с точно място; ":d" прекъсната
    if (line[0] === '%') { const [x, y, w, h, ...l] = line.slice(1).trim().split(/\s+/); doc.notes.push({ x: +x, y: +y, w: +w, h: +h, l: l.join(' ') }); continue; } // "% x y w h надпис" прекъсната рамка
    if (line[0] === '=') { doc.bus.push(...line.slice(1).trim().split(/\s+/)); continue; } // "= B0.Y0" 4-битова линия: чертае се само нулевият бит
    if (/^& (p[01ns]) /.test(line)) { const [, k, ...q] = line.split(/\s+/), pts = q.map(s => s.split(',').map(Number)), xs = pts.map(c => c[0]), ys = pts.map(c => c[1]), x = Math.min(...xs), y = Math.min(...ys); doc.notes.push({ k, pts, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, l: '' }); continue; } // "& p1 0,0 5,0" нарисувана линия: p1 захранване, p0 маса, pn неутрална, ps прекъсната
    if (line[0] === '&') { const [k, x, y, y2, l] = line.slice(1).trim().split(/\s+/); doc.notes.push({ k, x: +x, y: +y, y2: +y2 || 0, l: l || '', w: 0, h: 0 }); continue; } // "& res x y y2 +5V" резистор към линията на y2, "& key x y" ключ към маса: само рисунка
    const [id, t, x, y, ...rest] = line.split(/\s+/);
    if (!TYPES[t]) throw Error('Непознат тип: ' + line);
    const p = { id, t, x: +x, y: +y, in: {} }; let k = 0;
    for (const a of rest) {
      if (a[0] === '-') { const [, n, , v] = a.match(/^-(\w+)(=(.*))?$/) || [, a.slice(1)]; p[n] = v === undefined ? 1 : v !== '' && !isNaN(v) ? +v : n === 'pl' ? v : v.replace(/_/g, ' '); }
      else if (a.includes('=')) { const j = a.indexOf('='); p.in[a.slice(0, j)] = a.slice(j + 1); }
      else p.in[(TYPES[t].show ? '' : 'a') + k++] = a;
    }
    if (TYPES[t].gate || t === 'BUS') p.n = k;
    if (TYPES[t].matrix) for (const f of ['and', 'or']) p[f] = String(p[f]).split(',');
    if (doc.parts[id]) throw Error('Повторено име: ' + id);
    doc.parts[id] = p;
  }
  return doc;
}
const netOf = (doc, ref) => { // "G1" -> "G1.Y"
  if (ref === '0' || ref === '1' || ref === undefined || ref === '') return ref || null;
  if (ref.includes('.')) return ref;
  const p = doc.parts[ref]; if (!p) return null;
  if (p.t === 'OUT') return netOf(doc, p.in.a0);
  return ref + '.' + pinList(p).find(q => isOut(p, q)).id;
};

class Engine {
  constructor(doc, { unknown = false, rnd = Math.random } = {}) {
    this.doc = doc; this.rnd = rnd; this.unknown = unknown; this.on = {}; this.parts = []; this.nets = {};
    for (const p of Object.values(doc.parts)) {
      const T = TYPES[p.t], pins = pinList(p), q = { p, T, outs: pins.filter(o => isOut(p, o)).map(o => o.id), ins: pins.filter(o => !isOut(p, o)).map(o => [o.id, netOf(doc, p.in[o.id])]), st: {}, tol: 1 + rnd() * .04 };
      this.parts.push(q); q.outs.forEach(o => this.nets[p.id + '.' + o] = { id: p.id + '.' + o, v: X, sinks: [], by: q, last: -1e9 });
    }
    for (const q of this.parts) for (const [, n] of q.ins) if (this.nets[n]) this.nets[n].sinks.includes(q) || this.nets[n].sinks.push(q);
    this.reset();
  }
  read(n) { return n === '0' ? 0 : n === '1' ? 1 : this.nets[n] ? this.nets[n].v : Z; }
  val(ref) { return this.read(netOf(this.doc, ref)); }
  inputs(q) { const i = {}; for (const [k, n] of q.ins) i[k] = this.read(n); if (q.T.gate || q.T.matrix) i.a = q.ins.map(([k]) => i[k] === Z ? X : i[k]); return i; }
  evalPart(q, init) {
    const i = this.inputs(q), self = this;
    const o = q.T.eval(i, q.st, q.p, {
      init, coin: why => { const v = +(self.rnd() < .5); if (!init) self.on.note?.({ t: self.t, part: q.p, kind: 'coin', why, v }); return v; },
      setup() { for (const [k, n] of q.ins) if (!/^C|^[SR]_|MR/.test(k) && self.nets[n] && self.t - self.nets[n].last < 8 && self.t > 0) self.on.note?.({ t: self.t, part: q.p, kind: 'setup', pin: k, dt: self.t - self.nets[n].last }); },
    });
    if (q.p.stuck !== undefined) for (const k in o) o[k] = q.p.stuck;
    return { o, i };
  }
  reset() {
    this.t = 0; this.heap = []; this.seq = 0; this.pend = {}; this.trace = {};
    for (const n of Object.values(this.nets)) { n.v = X; n.last = -1e9; }
    if (!this.unknown) for (const [r, v] of Object.entries(this.doc.init || {})) { const n = this.nets[netOf(this.doc, r)]; if (n) n.v = v; }
    for (const q of this.parts) { q.st = q.T.seq ? { q: this.unknown && !/^(CNT|C290|SHR|D7)$/.test(q.p.t) ? X : q.p.q0 || 0 } : {};
      if (q.p.t === 'IN') this.nets[q.p.id + '.Y'].v = q.p.cur ?? q.p.v ?? 0;
      if (q.p.t === 'NUM') bits(q.p.cur ?? q.p.v ?? 0, 4).forEach((v, k) => this.nets[q.p.id + '.' + k].v = v); }
    const live = this.parts.filter(q => q.T.eval), hold = new Set(), tried = new Set();
    const relax = () => { for (let k = 0; k < 300; k++) { let ch = false; for (const q of live) { const { o } = this.evalPart(q, true); for (const n of q.outs) { const N = this.nets[q.p.id + '.' + n]; if (!hold.has(N) && N.v !== o[n]) { N.v = o[n]; ch = true; } } } if (!ch) return; } };
    relax();
    if (!this.unknown) {
      const hints = Object.entries(this.doc.init || {}).map(([r, v]) => [this.nets[netOf(this.doc, r)], v]);
      for (;;) {
        const h = hints.find(([n]) => !tried.has(n) && n.v === X), n = h ? h[0] : live.filter(q => q.T.gate).map(q => this.nets[q.p.id + '.Y']).find(n => n.v === X && !tried.has(n));
        if (!n) break; tried.add(n); hold.add(n); n.v = h ? h[1] : 0; relax(); hold.delete(n); relax();
      }
    }
    for (const n of Object.values(this.nets)) this.trace[n.id] = [[0, n.v]];
  }
  push(e) { const h = this.heap; h.push(e); let i = h.length - 1; while (i) { const p = i - 1 >> 1; if (h[p].t < e.t || h[p].t === e.t && h[p].s < e.s) break; h[i] = h[p]; i = p; } h[i] = e; }
  pop() { const h = this.heap, r = h[0], e = h.pop(); if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && (h[c + 1].t < h[c].t || h[c + 1].t === h[c].t && h[c + 1].s < h[c].s)) c++; if (e.t < h[c].t || e.t === h[c].t && e.s < h[c].s) break; h[i] = h[c]; i = c; } h[i] = e; } return r; }
  next() { while (this.heap.length && this.heap[0].dead) this.pop(); return this.heap.length ? this.heap[0].t : Infinity; }
  schedule(q, o, i) { // инерционно закъснение: по-къс импулс от закъснението се губи
    for (const k of q.outs) { const id = q.p.id + '.' + k, pe = this.pend[id], v = o[k];
      if (pe) { if (pe.v === v) continue; pe.dead = true; delete this.pend[id]; }
      if (this.nets[id].v === v) continue;
      this.push(this.pend[id] = { t: this.t + (q.p.td || q.T.td || 10) * q.tol, s: this.seq++, id, v, i, q }); }
  }
  set(vals) { // едновременна промяна на входове; NUM приема число
    const ch = [];
    for (const [id, v] of Object.entries(vals)) { const p = this.doc.parts[id]; p.cur = v;
      (p.t === 'NUM' ? bits(v, 4).map((b, k) => [id + '.' + k, b]) : [[id + '.Y', v]]).forEach(([n, b]) => { if (this.nets[n].v !== b) ch.push([n, b, null]); }); }
    this.apply(ch); return ch.length;
  }
  apply(ch) {
    const dirty = new Set();
    for (const [id, v, e] of ch) { const n = this.nets[id], old = n.v; n.v = v; n.last = this.t; this.trace[id].push([this.t, v]); n.sinks.forEach(q => q.T.eval && dirty.add(q)); this.on.change?.({ t: this.t, net: id, v, old, e }); }
    for (const q of dirty) { const { o, i } = this.evalPart(q, false); this.schedule(q, o, i); }
  }
  step() { // всички събития от следващия момент
    const t = this.next(); if (t === Infinity) return false; this.t = t; const ch = [];
    while (this.next() === t) { const e = this.pop(); delete this.pend[e.id]; ch.push([e.id, e.v, e]); }
    this.apply(ch); return true;
  }
  runTo(t) { let k = 0; while (this.next() <= t && k++ < 20000) this.step(); this.t = Math.max(this.t, t); }
  settle(max = 4000) { let k = 0; while (this.step()) if (++k > max) return false; return true; } // false = трепти
  refault(id) { const q = this.parts.find(q => q.p.id === id); if (q && q.T.eval) { const { o, i } = this.evalPart(q, false); this.schedule(q, o, i); } }
}
if (typeof module !== 'undefined') module.exports = { Engine, parse, TYPES, X, Z };
