/* محرك التسميع: يقارن اللي يسمعه من القارئ مع نص الآيات كلمة كلمة.
 * يعرف: الكلمة الصح، الكلمة الغلط، الكلمة الناقصة، والزيادة/التردد.
 * الطريقة: محاذاة (alignment) بين الكلام والنص مع تكلفة للخطأ والنقص والزيادة،
 * فلو رجعت تعيد مقطع أو نطيت آية يفهمها صح وما يخرب الباقي.
 */
(function (g) {
  'use strict';

  var DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

  // كتابات مختلفة لنفس الكلمة
  var EQ = { 'ميه': 'مايه', 'داوود': 'داود' };

  function norm(w) {
    var x = String(w)
      .replace(DIAC, '')
      .replace(/ی/g, 'ي').replace(/ک/g, 'ك')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
      .replace(/[^ء-ي]/g, '');
    return EQ[x] || x;
  }

  // الأرقام: التعرف على الصوت أحياناً يكتبها أرقام (3 بدل ثلاثة)
  var NUM = {
    '1': ['واحد', 'واحده', 'احد'], '2': ['اثنين', 'اثنان', 'اثنتا', 'اثنتي', 'اثنتين'], '3': ['ثلاث', 'ثلاثه'], '4': ['اربع', 'اربعه'],
    '5': ['خمس', 'خمسه'], '6': ['ست', 'سته'], '7': ['سبع', 'سبعه'], '8': ['ثمان', 'ثماني', 'ثمانيه'], '9': ['تسع', 'تسعه'],
    '10': ['عشر', 'عشره', 'عشرا'], '12': ['اثنتاعشره', 'اثنتيعشره', 'اثناعشر'], '40': ['اربعين', 'اربعون'], '100': ['مايه'], '1000': ['الف']
  };
  function token(w) {
    var d = String(w).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x660); }).replace(/[,،.٬]/g, '');
    var m = /^(\D*?)(\d+)$/.exec(d);
    if (m) return norm(m[1]) + '#' + String(+m[2]);
    return norm(w);
  }

  // الحروف المقطعة: «الف لام ميم» أو «ميم» بس أو «ا ل م» = الم
  var LN = { 'الف': 'ا', 'اليف': 'ا', 'لام': 'ل', 'ميم': 'م', 'مين': 'م', 'را': 'ر', 'صاد': 'ص', 'كاف': 'ك', 'ها': 'ه', 'عين': 'ع', 'طا': 'ط', 'سين': 'س', 'حا': 'ح', 'قاف': 'ق', 'نون': 'ن' };
  var LN1 = { 'لام': 1, 'ميم': 1, 'مين': 1, 'صاد': 1, 'كاف': 1, 'قاف': 1, 'سين': 1, 'نون': 1 };
  var MUQ = { 'الم': 1, 'المص': 1, 'الر': 1, 'المر': 1, 'كهيعص': 1, 'طه': 1, 'طسم': 1, 'طس': 1, 'يس': 1, 'ص': 1, 'حم': 1, 'عسق': 1, 'ق': 1, 'ن': 1 };
  function letterOf(w) { return LN[w] || (w.length === 1 && 'المرصكهيعطسحقن'.indexOf(w) >= 0 ? w : ''); }

  // نفس الكلمة لسا تنكتب وطالت: «ألف لام» صارت «ألف لام ميم»، أو «الرحي» صارت «الرحيم»
  function grew(a, b) {
    if (a === b) return true;
    if (a.charAt(0) === '~') { var l = b.charAt(0) === '~' ? b.slice(1) : letterOf(b); return !!l && a.slice(1).indexOf(l) === 0; }
    return a.length > b.length && b.length >= 2 && a.indexOf(b) === 0;
  }

  var ISTIADHA = ['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم'];
  var BASMALA = ['بسم', 'الله', 'الرحمن', 'الرحيم'];

  // يشيل الاستعاذة والبسملة من بداية الكلام (حتى لو انقالت نصها لين الحين)
  function stripLead(w, phrase) {
    var k = 0;
    while (k < phrase.length && k < w.length && w[k] === phrase[k]) k++;
    if (k > 0 && (k === w.length || k === phrase.length || k >= 2)) return w.slice(k);
    return w;
  }

  // نص الكلام -> كلمات جاهزة للمقارنة
  function prep(text, atStart) {
    var raw = String(text || '').split(/\s+/).map(token).filter(Boolean);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (letterOf(raw[i])) {
        var j = i, lt = '';
        while (j < raw.length && letterOf(raw[j])) { lt += letterOf(raw[j]); j++; }
        if (j - i >= 2 || LN1[raw[i]]) { out.push('~' + lt); i = j - 1; continue; }
      }
      out.push(raw[i]);
    }
    if (atStart) { out = stripLead(out, ISTIADHA); out = stripLead(out, BASMALA); }
    return out;
  }

  function lev(a, b) {
    var m = a.length, n = b.length, prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  // نفس الكلمة؟ مطابقة تامة، أو تسامح بسيط بالكلمات الطويلة بس (أخطاء التعرف على الصوت)
  function subseq(a, b) { var k = 0; for (var i = 0; i < b.length && k < a.length; i++) if (b[i] === a[k]) k++; return k === a.length; }

  // كلمات التعرف على الصوت يسمعها غلط دايماً
  var SOUND = { 'هدي': ['دم', 'هدا'], 'وهدي': ['ودم', 'وهدا'] };
  function same(a, b) {
    if (a === b) return true;
    if (b.charAt(0) === '^') { b = b.slice(1); return a === b || (a.charAt(0) === '~' && subseq(a.slice(1), b)); }
    if (a.charAt(0) === '~') return false;
    if (SOUND[b] && SOUND[b].indexOf(a) >= 0) return true;
    var h = a.indexOf('#');
    if (h >= 0) { var pre = a.slice(0, h), L = NUM[a.slice(h + 1)] || []; for (var q = 0; q < L.length; q++) if (pre + L[q] === b) return true; return false; }
    if (Math.min(a.length, b.length) < 5) return false;
    return 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.8;
  }

  var C = { SUB: 1, SKIP_OPEN: 1.2, SKIP_EXT: 0.4, EXTRA_OPEN: 1.0, EXTRA_EXT: 0.6, JOIN: 0.1, END: 0.7, MUQ: 0.3, MUQ_EXT: 0.1 };
  var special = function (a) { return a.indexOf('#') >= 0 || a.indexOf('~') >= 0; };
  var INF = 1e9;

  /* يحاذي كلمات الكلام T مع النص keys ابتداءً من start.
   * يرجع: end (أول كلمة ما وصلها) و marks لكل كلمة من start لين end. */
  function alignRun(T, keys, start, alts, upto) {
    var m = T.length;
    var n = Math.min(keys.length - start, m * 2 + 40);
    if (m === 0 || n <= 0) return { end: start, marks: [] };
    var W = n + 1, size = (m + 1) * W;
    var M = new Float64Array(size).fill(INF), D = new Float64Array(size).fill(INF), I = new Float64Array(size).fill(INF);
    var bM = new Int8Array(size), bD = new Int8Array(size), bI = new Int8Array(size), kM = new Int8Array(size);
    var eq = new Uint8Array(m * n), eqm = new Uint8Array(m * n), eqs = new Uint8Array(m * n), i, j, k2;
    for (i = 0; i < m; i++) for (j = 0; j < n; j++) {
      var al = alts && alts[start + j];
      eq[i * n + j] = same(T[i], keys[start + j]) || (al && al.indexOf(T[i]) >= 0) ? 1 : 0;
    }
    // كلمتين انسمعت كلمة وحدة («كل ما» = كلما) أو العكس («بعدما» = بعد ما): لازم تطابق تام
    var kmap = Object.create(null), pmap = Object.create(null), q, h;
    for (j = 0; j < n; j++) {
      (kmap[keys[start + j]] || (kmap[keys[start + j]] = [])).push(j);
      if (j) { k2 = keys[start + j - 1] + keys[start + j]; (pmap[k2] || (pmap[k2] = [])).push(j); }
    }
    for (i = 1; i < m; i++) {
      var tt = T[i - 1] + T[i];
      if ((h = kmap[tt])) for (q = 0; q < h.length; q++) eqm[i * n + h[q]] = 1;
      if (special(tt) || T[i - 1] === 'يا') for (j = 0; j < n; j++) if (same(tt, keys[start + j])) eqm[i * n + j] = 1;
    }
    for (i = 0; i < m; i++) {
      if ((h = pmap[T[i]])) for (q = 0; q < h.length; q++) eqs[i * n + h[q]] = 1;
      if (special(T[i])) for (j = 1; j < n; j++) if (same(T[i], keys[start + j - 1] + keys[start + j])) eqs[i * n + j] = 1;
    }

    // «الم» وأخواتها: التعرف نادراً يكتبها صح، فأي كلام مكانها ينحسب (مو الكلمات اللي بعدها)
    var mq = null;
    for (j = 0; j < n; j++) if (keys[start + j].charAt(0) === '^') {
      mq = mq || {};
      var fr = new Uint8Array(m), nx1 = keys[start + j + 1], nx2 = keys[start + j + 2];
      for (i = 0; i < m; i++) fr[i] = (nx1 !== undefined && same(T[i], nx1)) || (nx2 !== undefined && same(T[i], nx2)) ? 0 : 1;
      mq[j] = fr;
    }

    M[0] = 0;
    for (j = 1; j <= n; j++) {
      if (j === 1) { D[j] = C.SKIP_OPEN; bD[j] = 0; } else { D[j] = D[j - 1] + C.SKIP_EXT; bD[j] = 1; }
    }
    for (i = 1; i <= m; i++) {
      var r = i * W, pr = (i - 1) * W;
      if (i === 1) { I[r] = C.EXTRA_OPEN; bI[r] = 0; } else { I[r] = I[pr] + C.EXTRA_EXT; bI[r] = 2; }
      for (j = 1; j <= n; j++) {
        var x = r + j;
        // M: كلمة مقابل كلمة
        var a = M[pr + j - 1], b = D[pr + j - 1], c = I[pr + j - 1], best = a, bs = 0, kd = 0;
        if (b < best) { best = b; bs = 1; }
        if (c < best) { best = c; bs = 2; }
        best += eq[(i - 1) * n + j - 1] ? 0 : C.SUB;
        if (i >= 2 && eqm[(i - 1) * n + j - 1]) {
          var y2 = (i - 2) * W + j - 1, v = Math.min(M[y2], D[y2], I[y2]) + C.JOIN;
          if (v < best) { best = v; bs = M[y2] <= D[y2] && M[y2] <= I[y2] ? 0 : D[y2] <= I[y2] ? 1 : 2; kd = 1; }
        }
        if (j >= 2 && eqs[(i - 1) * n + j - 1]) {
          var y3 = pr + j - 2, v3 = Math.min(M[y3], D[y3], I[y3]) + C.JOIN;
          if (v3 < best) { best = v3; bs = M[y3] <= D[y3] && M[y3] <= I[y3] ? 0 : D[y3] <= I[y3] ? 1 : 2; kd = 2; }
        }
        if (mq && mq[j - 1]) {
          var fr2 = mq[j - 1];
          for (var ka = 1; ka <= 4 && ka <= i && fr2[i - ka]; ka++) {
            var y4 = (i - ka) * W + j - 1, v4 = Math.min(M[y4], D[y4], I[y4]) + C.MUQ + C.MUQ_EXT * (ka - 1);
            if (v4 < best) { best = v4; bs = M[y4] <= D[y4] && M[y4] <= I[y4] ? 0 : D[y4] <= I[y4] ? 1 : 2; kd = 10 + ka; }
          }
        }
        M[x] = best; bM[x] = bs; kM[x] = kd;
        // D: كلمة من النص انطافت
        a = M[x - 1] + C.SKIP_OPEN; b = D[x - 1] + C.SKIP_EXT; c = I[x - 1] + C.SKIP_OPEN; best = a; bs = 0;
        if (b < best) { best = b; bs = 1; }
        if (c < best) { best = c; bs = 2; }
        D[x] = best; bD[x] = bs;
        // I: كلمة زيادة بالكلام
        a = M[pr + j] + C.EXTRA_OPEN; b = D[pr + j] + C.EXTRA_OPEN; c = I[pr + j] + C.EXTRA_EXT; best = a; bs = 0;
        if (b < best) { best = b; bs = 1; }
        if (c < best) { best = c; bs = 2; }
        I[x] = best; bI[x] = bs;
      }
    }

    // النهاية حرة بالنص: ناخذ أقل تكلفة، ولو تساوت ناخذ الأبعد.
    // لو آخر كلمة قلتها هي آخر كلمة بالنص، نفضّل ننهي عندها (حتى لو نسيت اللي قبلها)
    var bestCost = INF, bestJ = 0, bestS = 2, last = m * W;
    var endHit = start + n === keys.length && (eq[(m - 1) * n + n - 1] || (m >= 2 && eqm[(m - 1) * n + n - 1]));
    for (j = 0; j <= n; j++) {
      var cm = M[last + j] - (j === n && endHit ? C.END : 0);
      if (cm <= bestCost + 1e-9) { bestCost = Math.min(bestCost, cm); bestJ = j; bestS = 0; }
      if (I[last + j] < bestCost - 1e-9) { bestCost = I[last + j]; bestJ = j; bestS = 2; }
    }

    var ops = [];
    i = m; j = bestJ; var s = bestS;
    while (i > 0 || j > 0) {
      var y = i * W + j;
      if (s === 0) {
        var kk = kM[y]; s = bM[y];
        if (kk === 1) { ops.push({ t: 'ok', i: i - 1, j: j - 1, i0: i - 2 }); i -= 2; j--; }
        else if (kk >= 10) { ops.push({ t: 'ok', i: i - 1, j: j - 1, i0: i - (kk - 10) }); i -= kk - 10; j--; }
        else if (kk === 2) { ops.push({ t: 'ok', i: i - 1, j: j - 1 }, { t: 'ok', i: i - 1, j: j - 2 }); i--; j -= 2; }
        else { ops.push({ t: eq[(i - 1) * n + j - 1] ? 'ok' : 'wrong', i: i - 1, j: j - 1 }); i--; j--; }
      }
      else if (s === 1) { ops.push({ t: 'skip', j: j - 1 }); s = bD[y]; j--; }
      else { ops.push({ t: 'extra', i: i - 1 }); s = bI[y]; i--; }
    }
    ops.reverse();

    // نثبّت بس الكلام اللي قبل upto، بس القرار انحسب وهو شايف اللي بعده
    var used = m;
    if (upto !== undefined && upto < m) {
      var P = 0;
      while (P < ops.length && !(ops[P].i !== undefined && ops[P].i >= upto)) P++;
      used = upto;
      if (P < ops.length && ops[P].i0 !== undefined && ops[P].i0 < upto) { used = ops[P].i + 1; P++; } // كلمات انضمت: لا نقسمها
      ops = ops.slice(0, P);
      while (ops.length && ops[ops.length - 1].t === 'skip') ops.pop();
      bestJ = 0; for (k = 0; k < ops.length; k++) if (ops[k].j !== undefined && ops[k].j + 1 > bestJ) bestJ = ops[k].j + 1;
    }

    var marks = [], extraFlag = false, extras = [], lastJ = -1;
    for (var k = 0; k < ops.length; k++) {
      var op = ops[k];
      if (op.t === 'extra') {
        // لو الكلمة الزيادة تكرار لشي قريب (القارئ يعيد) عادي، غير جذي نعلّم الكلمة اللي بعدها
        var g0 = start + lastJ, rep = false;
        for (var q = Math.max(0, g0 - 10); q <= Math.min(keys.length - 1, g0 + 10); q++) if (same(T[op.i], keys[q])) { rep = true; break; }
        if (!rep) { extraFlag = true; extras.push(T[op.i]); }
        continue;
      }
      lastJ = op.j;
      if (op.t === 'ok') { marks.push({ i: start + op.j, st: extraFlag ? 'fixed' : 'ok', extra: extraFlag ? extras.join(' ') : '' }); }
      else if (op.t === 'wrong') { marks.push({ i: start + op.j, st: 'wrong', heard: T[op.i] }); }
      if (op.t !== 'skip') { extraFlag = false; extras = []; }
      else marks.push({ i: start + op.j, st: 'skip' });
    }
    return { end: start + bestJ, marks: marks, cost: bestCost, used: used };
  }

  /* يتابع القراءة على مدى جلسات استماع متتالية */
  function Tracker(keys, alts) {
    this.keys = keys;
    this.alts = alts || [];  // كلمات قلت عنها «قلتها صح» (لكل مكان)
    this.force = {};         // كلمات اعتبرناها صح
    this.lenient = -1;       // المايك انقطع بنص الكلام: نسامح أول كلمتين ضاعت
    this.st = new Array(keys.length).fill('');
    this.heard = new Array(keys.length).fill('');
    this.extra = new Array(keys.length).fill('');
    this.p = 0;        // كل اللي قبله مثبّت
    this.pe = 0;       // نهاية المعاينة الحالية
    this.consumed = 0; // كم كلمة نهائية من الجلسة الحالية انحسبت
    this.alerted = {};
    this.lastWords = [];
    this.base = 0;     // جلسة مكمّلة: كم كلمة من أول الجلسة مو لنا
    this.drop = [];    // كلمات كانت لسا تنكتب لما بدينا، نشيلها لو تكررت بأول الكلام
    this.raw = null;   // كل كلام الجلسة (عشان نسلّمه للمتتبع اللي بعدنا)
    this.rawFin = 0;
  }

  Tracker.prototype._apply = function (r, commit) {
    var changed = [], i;
    for (i = this.p; i < this.pe; i++) if (this.st[i]) { this.st[i] = ''; this.heard[i] = ''; this.extra[i] = ''; changed.push(i); }
    if (this.lenient === this.p) {
      var k = 0;
      while (k < r.marks.length && k < 3 && r.marks[k].st === 'skip' && r.marks[k].i === this.p + k) k++;
      if (k > 0 && k <= 2 && r.marks[k] && (r.marks[k].st === 'ok' || r.marks[k].st === 'fixed')) for (var q = 0; q < k; q++) r.marks[q] = { i: r.marks[q].i, st: 'ok' };
    }
    for (i = 0; i < r.marks.length; i++) {
      var mk = r.marks[i], f = this.force[mk.i];
      this.st[mk.i] = f ? 'ok' : mk.st; this.heard[mk.i] = f ? '' : mk.heard || ''; this.extra[mk.i] = f ? '' : mk.extra || ''; changed.push(mk.i);
    }
    this.pe = Math.max(r.end, this.p);
    if (commit) this.p = this.pe;
    return changed;
  };

  // تنبيه على الغلط والنقص بس لما يتأكد (يعني جت بعده كلمة)
  Tracker.prototype._alerts = function (all) {
    var out = [], lim = all ? this.pe : this.pe - 1;
    for (var i = 0; i < lim; i++) {
      var s = this.st[i];
      if ((s === 'wrong' || s === 'skip') && !this.alerted[i]) { this.alerted[i] = 1; out.push(i); }
    }
    return out;
  };

  Tracker.prototype.feed = function (finalStr, interimStr) {
    var fin = prep(finalStr, true);
    var int = prep(interimStr, fin.length === 0);
    var all = fin.concat(int), changed = [], cut = 0;
    this.raw = all; this.rawFin = fin.length;
    if (this.base || this.drop.length) {
      // نكمّل على جلسة مايك شغالة: نتجاهل اللي انقال قبل ما نبدأ
      var s = all.slice(this.base), d = 0;
      while (d < this.drop.length && d < s.length && (same(s[d], this.drop[d]) || grew(s[d], this.drop[d]))) { this.drop[d] = s[d]; d++; }
      var off = this.base + d;
      if (s.length > this.drop.length || d < Math.min(this.drop.length, s.length)) { this.base = off; this.drop = []; }
      all = all.slice(off);
      fin = fin.slice(Math.min(off, fin.length));
    }
    // نثبّت الكلام القديم أول بأول عشان تبقى الحسبة خفيفة،
    // ونخلي آخر كم كلمة بدون تثبيت، والقرار ينحسب وهو شايف الكلام اللي بعده
    if (fin.length - this.consumed >= 30) cut = fin.length - 8;
    else if (all.length - this.consumed > 60) cut = all.length - 15;
    if (cut > this.consumed) {
      var rc = alignRun(all.slice(this.consumed), this.keys, this.p, this.alts, cut - this.consumed);
      changed = changed.concat(this._apply(rc, true));
      this.consumed += rc.used;
    }
    var words = all.slice(this.consumed);
    this.lastWords = all;
    changed = changed.concat(this._apply(alignRun(words, this.keys, this.p, this.alts), false));
    return { changed: changed, alerts: this._alerts(false) };
  };

  // يرجع لبداية آية عشان القارئ يعيدها (الكلام اللي قبل ينحسب منتهي)
  Tracker.prototype.rewind = function (s) {
    var changed = [];
    for (var i = s; i < this.st.length; i++) {
      if (this.st[i]) changed.push(i);
      this.st[i] = ''; this.heard[i] = ''; this.extra[i] = ''; delete this.alerted[i]; delete this.force[i];
    }
    this.p = this.pe = s; this.consumed = this.lastWords.length;
    return changed;
  };

  // نسخة من الحالة قبل التدريب على آية، وترجيعها بعده
  Tracker.prototype.snapshot = function () {
    var al = {}; for (var k in this.alerted) al[k] = 1;
    return { st: this.st.slice(), heard: this.heard.slice(), extra: this.extra.slice(), alerted: al, pe: this.pe };
  };

  Tracker.prototype.restore = function (snap, from) {
    var changed = [], np = snap.pe > from ? snap.pe : Math.min(this.pe, from);
    for (var i = from; i < this.st.length; i++) {
      if (this.st[i] !== snap.st[i]) changed.push(i);
      this.st[i] = snap.st[i]; this.heard[i] = snap.heard[i]; this.extra[i] = snap.extra[i];
      if (snap.alerted[i]) this.alerted[i] = 1; else delete this.alerted[i];
    }
    this.p = this.pe = np; this.consumed = this.lastWords.length;
    return changed;
  };

  // «قلتها صح»: الكلمة تنحسب صح، واللي سمعه منك ينقبل لهالمكان بعدين
  Tracker.prototype.accept = function (i, heard) {
    if (heard) { var a = this.alts[i] || (this.alts[i] = []); if (a.indexOf(heard) < 0) a.push(heard); }
    this.force[i] = 1; this.st[i] = 'ok'; this.heard[i] = ''; this.extra[i] = ''; this.alerted[i] = 1;
    return [i];
  };

  // المايك رجع يشتغل بروحه وهو انقطع بنص الكلام
  Tracker.prototype.gap = function () { this.lenient = this.p; };

  // قد إيش النص قريب من الآيات اللي حوالينا (نختار أحسن تخمين من التعرف على الصوت)
  Tracker.prototype.fit = function (text) {
    var w = prep(text, false), a = Math.max(0, this.p - 10), b = Math.min(this.keys.length, this.pe + 40), sc = 0;
    for (var i = 0; i < w.length; i++) {
      var hit = false;
      for (var j = a; j < b && !hit; j++) if (same(w[i], this.keys[j]) || (this.alts[j] && this.alts[j].indexOf(w[i]) >= 0)) hit = true;
      sc += hit ? 1 : -0.5;
    }
    return sc;
  };

  // متتبع جديد يكمّل على نفس جلسة المايك (المايك ما وقف)
  Tracker.prototype.carry = function (prev) {
    if (prev.raw) { this.base = prev.rawFin; this.drop = prev.raw.slice(prev.rawFin); }
    else { this.base = prev.base; this.drop = prev.drop.slice(); }
  };

  Tracker.prototype.endSession = function () {
    this.p = this.pe; this.consumed = 0; this.lastWords = [];
    this.base = 0; this.drop = []; this.raw = null; this.rawFin = 0; this.lenient = -1;
    return { changed: [], alerts: this._alerts(true) };
  };

  // تنبيهات آخر كلمة (ما جت بعدها كلمة تأكدها)
  Tracker.prototype.flush = function () { return this._alerts(true); };

  Tracker.prototype.done = function () { return this.keys.length > 0 && this.pe >= this.keys.length; };

  Tracker.prototype.counts = function () {
    var c = { ok: 0, wrong: 0, skip: 0, fixed: 0 };
    for (var i = 0; i < this.st.length; i++) if (c[this.st[i]] !== undefined) c[this.st[i]]++;
    return c;
  };

  // كلمة النص -> مفتاح المقارنة. الحروف المقطعة (مكتوبة حروف بدون همزة مثل «الم») تاخذ ^ قدامها،
  // عشان ما تختلط مع «ألم تعلم» أو «المرء»
  function key(raw) {
    var x = norm(raw), bare = String(raw).replace(DIAC, '');
    return MUQ[x] && bare === x ? '^' + x : x;
  }
  g.Tasmee = { norm: norm, key: key, prep: prep, same: same, alignRun: alignRun, Tracker: Tracker };
})(typeof window !== 'undefined' ? window : globalThis);
