/* محرك التسميع: يقارن اللي يسمعه من القارئ مع نص الآيات كلمة كلمة.
 * يعرف: الكلمة الصح، الكلمة الغلط، الكلمة الناقصة، والزيادة/التردد.
 * الطريقة: محاذاة (alignment) بين الكلام والنص مع تكلفة للخطأ والنقص والزيادة،
 * فلو رجعت تعيد مقطع أو نطيت آية يفهمها صح وما يخرب الباقي.
 */
(function (g) {
  'use strict';

  var DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

  function norm(w) {
    return String(w)
      .replace(DIAC, '')
      .replace(/ی/g, 'ي').replace(/ک/g, 'ك')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
      .replace(/[^ء-ي]/g, '');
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
    var raw = String(text || '').split(/\s+/).map(norm).filter(Boolean);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (raw[i] === 'الف' && raw[i + 1] === 'لام' && raw[i + 2] === 'ميم') { out.push('الم'); i += 2; continue; }
      if (raw[i] === 'يا' && i + 1 < raw.length) { out.push('يا' + raw[i + 1]); i++; continue; }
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
  function same(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5) return false;
    return 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.8;
  }

  var C = { SUB: 1, SKIP_OPEN: 1.2, SKIP_EXT: 0.4, EXTRA_OPEN: 1.0, EXTRA_EXT: 0.5 };
  var INF = 1e9;

  /* يحاذي كلمات الكلام T مع النص keys ابتداءً من start.
   * يرجع: end (أول كلمة ما وصلها) و marks لكل كلمة من start لين end. */
  function alignRun(T, keys, start) {
    var m = T.length;
    var n = Math.min(keys.length - start, m * 2 + 40);
    if (m === 0 || n <= 0) return { end: start, marks: [] };
    var W = n + 1, size = (m + 1) * W;
    var M = new Float64Array(size).fill(INF), D = new Float64Array(size).fill(INF), I = new Float64Array(size).fill(INF);
    var bM = new Int8Array(size), bD = new Int8Array(size), bI = new Int8Array(size);
    var eq = new Uint8Array(m * n), i, j;
    for (i = 0; i < m; i++) for (j = 0; j < n; j++) eq[i * n + j] = same(T[i], keys[start + j]) ? 1 : 0;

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
        var a = M[pr + j - 1], b = D[pr + j - 1], c = I[pr + j - 1], best = a, bs = 0;
        if (b < best) { best = b; bs = 1; }
        if (c < best) { best = c; bs = 2; }
        M[x] = best + (eq[(i - 1) * n + j - 1] ? 0 : C.SUB); bM[x] = bs;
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

    // النهاية حرة بالنص: ناخذ أقل تكلفة، ولو تساوت ناخذ الأبعد
    var bestCost = INF, bestJ = 0, bestS = 2, last = m * W;
    for (j = 0; j <= n; j++) {
      if (M[last + j] <= bestCost + 1e-9) { bestCost = Math.min(bestCost, M[last + j]); bestJ = j; bestS = 0; }
      if (I[last + j] < bestCost - 1e-9) { bestCost = I[last + j]; bestJ = j; bestS = 2; }
    }

    var ops = [];
    i = m; j = bestJ; var s = bestS;
    while (i > 0 || j > 0) {
      var y = i * W + j;
      if (s === 0) { ops.push({ t: eq[(i - 1) * n + j - 1] ? 'ok' : 'wrong', i: i - 1, j: j - 1 }); s = bM[y]; i--; j--; }
      else if (s === 1) { ops.push({ t: 'skip', j: j - 1 }); s = bD[y]; j--; }
      else { ops.push({ t: 'extra', i: i - 1 }); s = bI[y]; i--; }
    }
    ops.reverse();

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
    return { end: start + bestJ, marks: marks, cost: bestCost };
  }

  /* يتابع القراءة على مدى جلسات استماع متتالية */
  function Tracker(keys) {
    this.keys = keys;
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
    for (i = 0; i < r.marks.length; i++) {
      var mk = r.marks[i];
      this.st[mk.i] = mk.st; this.heard[mk.i] = mk.heard || ''; this.extra[mk.i] = mk.extra || ''; changed.push(mk.i);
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
      while (d < this.drop.length && d < s.length && same(s[d], this.drop[d])) d++;
      var off = this.base + d;
      if (s.length > this.drop.length || d < Math.min(this.drop.length, s.length)) { this.base = off; this.drop = []; }
      all = all.slice(off);
      fin = fin.slice(Math.min(off, fin.length));
    }
    // نثبّت الكلام القديم أول بأول عشان تبقى الحسبة خفيفة
    if (fin.length - this.consumed >= 30) cut = fin.length;
    else if (all.length - this.consumed > 60) cut = all.length - 15;
    if (cut > this.consumed) {
      changed = changed.concat(this._apply(alignRun(all.slice(this.consumed, cut), this.keys, this.p), true));
      this.consumed = cut;
    }
    var words = all.slice(this.consumed);
    this.lastWords = all;
    changed = changed.concat(this._apply(alignRun(words, this.keys, this.p), false));
    return { changed: changed, alerts: this._alerts(false) };
  };

  // يرجع لبداية آية عشان القارئ يعيدها (الكلام اللي قبل ينحسب منتهي)
  Tracker.prototype.rewind = function (s) {
    var changed = [];
    for (var i = s; i < this.st.length; i++) {
      if (this.st[i]) changed.push(i);
      this.st[i] = ''; this.heard[i] = ''; this.extra[i] = ''; delete this.alerted[i];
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

  // متتبع جديد يكمّل على نفس جلسة المايك (المايك ما وقف)
  Tracker.prototype.carry = function (prev) {
    if (prev.raw) { this.base = prev.rawFin; this.drop = prev.raw.slice(prev.rawFin); }
    else { this.base = prev.base; this.drop = prev.drop.slice(); }
  };

  Tracker.prototype.endSession = function () {
    this.p = this.pe; this.consumed = 0; this.lastWords = [];
    this.base = 0; this.drop = []; this.raw = null; this.rawFin = 0;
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

  g.Tasmee = { norm: norm, prep: prep, same: same, alignRun: alignRun, Tracker: Tracker };
})(typeof window !== 'undefined' ? window : globalThis);
