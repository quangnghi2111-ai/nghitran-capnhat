/* NT Kido – app điện thoại phụ huynh (trang web cài lên màn hình điện thoại).
 * Nói chuyện với máy tính của con qua máy chủ Google Apps Script của anh Nghi. Lệnh tới máy trong 1–2 phút.
 * Mỗi lệnh được ký bằng khóa riêng của điện thoại này (ed.js); máy tính chỉ làm lệnh có chữ ký đúng.
 * © Nghi Trần Software */
(function () {
  'use strict';
  var SERVER = 'https://script.google.com/macros/s/AKfycbzWf_yZyqKP3gVaTfYN4dFVNuxoDg5Xnp0DbRVujNQpCNIWk-V1lmExE7zaRPWTPCHDjA/exec';
  var ZALO = 'https://zalo.me/0938084583';
  var KEY = 'ntkido_ph_v1';
  var E = window.NTEd;
  var app = document.getElementById('app');

  // ------------------------------------------------------------ lưu trên điện thoại
  var S = load();
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') { o.links = o.links || []; return o; } } catch (e) { }
    return { seed: '', pub: '', pname: '', links: [], seq: 0, pending: null };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function ensureKey() {
    if (S.seed && S.pub) return Promise.resolve();
    var seed = new Uint8Array(32); crypto.getRandomValues(seed);
    return E.publicKey(seed).then(function (pub) { S.seed = E.hex(seed); S.pub = E.hex(pub); save(); });
  }

  // ------------------------------------------------------------ tiện ích
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dur(sec) { var m = Math.round((sec || 0) / 60); if (m < 60) return m + ' phút'; return Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) + ' phút' : ''); }
  function mins(m) { m = Math.round(m || 0); if (m <= 0) return '0 phút'; if (m < 60) return m + ' phút'; return Math.floor(m / 60) + ' giờ' + (m % 60 ? ' ' + (m % 60) : ''); }
  function hm(ms) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function dmy(ms) { var d = new Date(ms); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function addHm(t, m) { var p = String(t || '').split(':'); if (p.length < 2) return ''; var x = (+p[0]) * 60 + (+p[1]) + Math.round(m); x = ((x % 1440) + 1440) % 1440; return ('0' + Math.floor(x / 60)).slice(-2) + ':' + ('0' + (x % 60)).slice(-2); }
  function isoHm(s) { var m = /T(\d\d:\d\d)/.exec(s || ''); return m ? m[1] : ''; }
  var COLORS = ['#B91C1C', '#1D4ED8', '#15803D', '#7C3AED', '#B45309', '#0E7490', '#BE185D', '#334155'];
  function avColor(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) & 0x7fffffff; return COLORS[x % COLORS.length]; }
  function ico(d, size) { return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var I = {
    back: '<path d="M15 5l-7 7 7 7"/>', pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    log: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.3-7 8-7s7 2.5 8 7"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>', refresh: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'
  };
  var DAYS = [1, 2, 3, 4, 5, 6, 0];
  function dshort(d) { return d === 0 ? 'CN' : 'T' + (d + 1); }

  var toastT;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = 'none'; }, 3800);
  }

  // ------------------------------------------------------------ máy chủ
  function api(a, body, timeout) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, timeout || 30000);
    var o = Object.assign({ a: a }, body || {});
    if (S.tk && /^(ph_|tk_)/.test(a) && !o.tk) o.tk = S.tk;
    var payload = JSON.stringify(o);
    return fetch(SERVER, { method: 'POST', body: payload, redirect: 'follow', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, net: true, err: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' }; })
      .then(function (j) { clearTimeout(t); j = j || { ok: false, err: 'Máy chủ trả lời rỗng' }; if (j.auth && S.tk && a !== 'tk_logout') signedOut(j.err); return j; });
  }

  // ------------------------------------------------------------ trạng thái màn hình
  var V = { name: startView(), ptok: '', tab: 'tq' };
  var M = {};        // ptok -> dữ liệu máy (ph_get hoặc ph_list)
  var CMDS = {};     // ptok -> danh sách lệnh (ph_cmds)
  var DRAFT = {};    // ptok -> bản nháp cài đặt đang sửa {sec, cfg}
  var UI = { appq: '', appf: 'all', period: '7', from: '', to: '', logf: 'all', pairing: null, stepToday: null, f: {}, eye: {}, phones: null, locked: !!(S.tk && S.pinH), pin: '' };

  function go(name, ptok, tab) {
    V = { name: name, ptok: ptok || '', tab: tab || 'tq' };
    window.scrollTo(0, 0);
    render(); refresh(true);
  }
  function link(ptok) { for (var i = 0; i < S.links.length; i++) if (S.links[i].ptok === ptok) return S.links[i]; return null; }
  function mname(ptok) { var l = link(ptok), m = M[ptok]; return (l && l.custom) || (m && m.name) || (l && l.name) || 'Máy tính'; }

  // ------------------------------------------------------------ trạng thái máy
  function lost(m) { return !m || !m.st || !m.seen || (m.now - m.seen) > 330000; }
  function stateOf(m) {
    if (!m || !m.st) return ['Chưa có dữ liệu', 'p-gray'];
    var st = m.st;
    if (lost(m)) return ['Mất kết nối', 'p-gray'];
    if (st.paused) return ['Tạm dừng bảo vệ', 'p-blue'];
    if (st.locked && st.kind === 'break') return ['Đang nghỉ giải lao', 'p-amber'];
    if (st.locked && st.kind === 'ready') return ['Nghỉ xong, chờ vào lại', 'p-amber'];
    if (st.locked) return ['Đang khóa', 'p-red'];
    if (!st.inUse) return ['Không ai dùng', 'p-gray'];
    return ['Đang dùng', 'p-green'];
  }
  function pill(m) { var s = stateOf(m); return '<span class="pill ' + s[1] + '"><i></i>' + h(s[0]) + '</span>'; }
  function expired(m) { return m && m.st && m.st.lic && m.st.lic.state === 'expired'; }
  function leftToday(st) { return st.limit > 0 ? Math.max(0, st.limit + st.bonus - st.used / 60) : -1; }
  function summary(m) {
    if (lost(m)) return 'Lần cuối báo lúc ' + (m && m.seen ? hm(m.seen) + (dmy(m.seen) !== dmy(Date.now()) ? ' ' + dmy(m.seen) : '') : '—') +
      '. Máy tắt hoặc mất mạng. Khi mất mạng, máy vẫn khóa theo giờ đã đặt.';
    var st = m.st, used = 'Đã dùng ' + dur(st.used);
    if (st.locked) return used + ' · ' + (st.reason || 'Đang khóa');
    if (st.limit > 0) return used + ' · Còn ' + mins(leftToday(st));
    return used + ' · Hôm nay không giới hạn giờ';
  }

  // ------------------------------------------------------------ gửi lệnh
  var LABEL = {
    lock: 'Khóa ngay', relock: 'Hủy mở khóa, về theo lịch', resume: 'Bật lại bảo vệ', resetbonus: 'Bỏ cộng/bớt giờ hôm nay',
    skipbreak: 'Bỏ qua lượt nghỉ', refreshapps: 'Làm mới danh sách ứng dụng'
  };
  function labelOf(b) {
    if (!b) return 'Lệnh';
    if (b.act === 'unlock') return b.n > 0 ? 'Mở ' + mins(b.n) : 'Mở hết hôm nay';
    if (b.act === 'pause') return 'Tạm dừng ' + mins(b.n);
    if (b.act === 'settoday') return 'Giờ được dùng hôm nay: ' + mins(b.n);
    if (b.act === 'appbonus') return (b.n > 0 ? '+' : '') + b.n + ' phút ' + (b.s || '');
    if (b.act === 'setcfg') return b.s === 'schedule' ? 'Lưu lịch dùng máy' : b.s === 'web' ? 'Lưu chặn web' : 'Lưu chặn ứng dụng';
    return LABEL[b.act] || b.act;
  }

  function send(ptok, act, n, s, cfg) {
    var m = M[ptok];
    if (!m || !m.mid) { toast('Chưa có thông tin máy, đợi tải xong rồi bấm lại.'); return Promise.resolve(false); }
    if (expired(m)) { toast('Máy này đã hết hạn bản quyền – điều khiển từ điện thoại tạm tắt.'); return Promise.resolve(false); }
    var seq = Math.max(Date.now() + (S.skew || 0), (S.seq || 0) + 1); S.seq = seq; save();
    var lk = link(ptok), seed = (lk && lk.seed) || S.seed;
    var b = { mid: m.mid, seq: seq, act: act, n: n || 0, t: Date.now() };
    if (s) b.s = s;
    if (cfg) b.cfg = cfg;
    var body = JSON.stringify(b);
    return E.sign(E.unhex(seed), E.utf8('NTKido-cmd|' + body)).then(function (sig) {
      return api('ph_cmd', { ptok: ptok, body: body, sig: E.hex(sig) });
    }).then(function (r) {
      if (!r.ok) { if (!r.auth) toast(r.err || 'Chưa gửi được lệnh'); if (r.gone) dropLink(ptok); return false; }
      CMDS[ptok] = [{ id: r.id, act: act, body: body, at: Date.now(), state: 'cho', mine: true, pname: S.pname }].concat(CMDS[ptok] || []);
      toast('Đã gửi: ' + labelOf(b) + '. Máy nhận trong 1–2 phút.');
      render(); pollCmds(ptok, 0);
      return true;
    });
  }

  var cmdTimer = {};
  function pollCmds(ptok, tries) {
    clearTimeout(cmdTimer[ptok]);
    cmdTimer[ptok] = setTimeout(function () {
      api('ph_cmds', { ptok: ptok }).then(function (r) {
        if (!r.ok) return;
        var before = (CMDS[ptok] || []).filter(function (c) { return c.state === 'cho'; }).length;
        CMDS[ptok] = r.list;
        var wait = r.list.filter(function (c) { return c.state === 'cho' && c.mine; }).length;
        if (wait < before) getMachine(ptok);
        if (V.ptok === ptok || V.name === 'log') render();
        if (wait > 0 && tries < 40) pollCmds(ptok, tries + 1);
      });
    }, tries === 0 ? 6000 : 10000);
  }

  function pendingBanner(ptok) {
    var list = CMDS[ptok] || [], now = Date.now(), out = '';
    list.filter(function (c) { return c.mine && (c.state === 'cho' || now - (c.done || c.at) < 120000); }).slice(0, 3).forEach(function (c) {
      var b = null; try { b = JSON.parse(c.body); } catch (e) { b = { act: c.act }; }
      if (c.state === 'cho') out += '<div class="note blue row"><span class="spin"></span><span>Đang gửi: ' + h(labelOf(b)) + '. Máy nhận trong 1–2 phút, xong sẽ báo ở đây.</span></div>';
      else if (c.state === 'xong') out += '<div class="note green">Máy đã nhận: ' + h(labelOf(b)) + (c.done ? ' lúc ' + hm(c.done) : '') + '.</div>';
      else if (c.state === 'loi') out += '<div class="note red">Máy không làm "' + h(labelOf(b)) + '": ' + h(c.res) + '</div>';
    });
    return out;
  }

  // ------------------------------------------------------------ tải dữ liệu
  var busy = false, lastList = 0;
  function refresh(force) {
    if (busy || document.hidden || UI.locked) return;
    if (V.name === 'm' && V.ptok) { getMachine(V.ptok); return; }
    if (V.name === 'acct' && force) loadPhones();
    if (V.name === 'list' || V.name === 'lic' || V.name === 'log') {
      if (!force && Date.now() - lastList < 20000) return;
      getList();
      if (V.name === 'log') S.links.forEach(function (l) { getMachine(l.ptok, true); api('ph_cmds', { ptok: l.ptok }).then(function (r) { if (r.ok) { CMDS[l.ptok] = r.list; render(); } }); });
    }
  }
  function getList() {
    if (!S.links.length) return;
    busy = true;
    api('ph_list', { ptoks: S.links.map(function (l) { return l.ptok; }) }).then(function (r) {
      busy = false; lastList = Date.now();
      if (!r.ok) { if (r.net) toast(r.err); return; }
      if (r.now) S.skew = r.now - Date.now();
      var gone = [];
      r.list.forEach(function (o, i) {
        var l = S.links[i]; if (!l) return;
        if (o.gone) { gone.push(l.ptok); return; }
        var old = M[l.ptok] || {};
        M[l.ptok] = Object.assign(old, o);
        if (o.name && l.name !== o.name) { l.name = o.name; save(); }
      });
      gone.forEach(dropLink);
      render();
    });
  }
  function getMachine(ptok, quiet) {
    if (!quiet) busy = true;
    return api('ph_get', { ptok: ptok }).then(function (r) {
      if (!quiet) busy = false;
      if (!r.ok) { if (r.gone) dropLink(ptok); else if (r.net && !quiet) toast(r.err); render(); return; }
      M[ptok] = r; r.full = true; if (r.now) S.skew = r.now - Date.now();
      if (!CMDS[ptok]) api('ph_cmds', { ptok: ptok }).then(function (c) { if (c.ok) { CMDS[ptok] = c.list; render(); if (c.list.some(function (x) { return x.state === 'cho' && x.mine; })) pollCmds(ptok, 1); } });
      render();
    });
  }
  function dropLink(ptok) {
    var l = link(ptok);
    if (!l) return;
    S.links = S.links.filter(function (x) { return x.ptok !== ptok; }); save();
    delete M[ptok];
    if (S.tk) api('tk_drop', { ptok: ptok });
    toast('"' + (l.custom || l.name) + '" không còn ghép với điện thoại này (đã gỡ trên máy tính).');
    if (V.ptok === ptok) go(homeView());
  }
  setInterval(function () { refresh(false); }, 30000);
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (S.tk && S.pinH && hiddenAt && Date.now() - hiddenAt > 60000 && !UI.locked) { UI.locked = true; UI.pin = ''; render(); }
    refresh(true);
  });

  // ------------------------------------------------------------ khung trang
  function nav() {
    var t = V.name === 'log' ? 'log' : V.name === 'lic' ? 'lic' : V.name === 'acct' ? 'acct' : 'list';
    function b(id, label, icon) { return '<button data-go="' + id + '" class="' + (t === id ? 'on' : '') + '"' + (t === id ? ' aria-current="page"' : '') + '>' + ico(icon) + label + '</button>'; }
    return '<nav class="nav" aria-label="Mục chính"><div>' + b('list', 'Máy tính', I.pc) + b('log', 'Nhật ký', I.log) + b('lic', 'Bản quyền', I.key) + b('acct', 'Tài khoản', I.user) + '</div></nav>';
  }
  function top(title, sub, backTo, right) {
    return '<div class="top">' + (backTo ? '<button class="back" data-go="' + backTo + '" aria-label="Quay lại">' + ico(I.back, 24) + '</button>' : '') +
      '<div class="grow"><h1>' + h(title) + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' + (right || '') + '</div>';
  }

  function render() {
    var html = '';
    try {
      if (UI.locked) html = vPin();
      else if (AUTHV[V.name]) html = AUTHV[V.name]();
      else if (V.name === 'pair') html = vPair();
      else if (V.name === 'm') html = vMachine();
      else if (V.name === 'log') html = vLog();
      else if (V.name === 'lic') html = vLic();
      else if (V.name === 'help') html = vHelp();
      else if (V.name === 'acct') html = S.tk ? vAcct() : vMigrate();
      else html = vList();
    } catch (e) { html = '<div class="wrap"><div class="note red">Lỗi hiển thị: ' + h(e.message) + '</div></div>'; }
    var y = window.scrollY, f = document.activeElement, fid = f && f.id, fsel = f && f.selectionStart;
    var noNav = UI.locked || AUTHV[V.name] || (V.name === 'pair' && !S.links.length && !S.tk);
    app.innerHTML = html + (noNav ? '' : nav());
    window.scrollTo(0, y);
    if (fid) { var nf = document.getElementById(fid); if (nf) { nf.focus(); try { if (fsel != null) nf.setSelectionRange(fsel, fsel); } catch (e) { } } }
  }

  // ------------------------------------------------------------ ghép điện thoại
  function vPair() {
    var p = UI.pairing;
    var body = '<div class="wrap">' +
      '<div class="hero"><h2>Ghép điện thoại với máy tính của con</h2><div style="font-size:14px;opacity:.92">Chỉ điện thoại đã ghép mới khóa, mở hay cộng phút được. Con không tự gửi lệnh từ máy khác được.</div></div>' +
      '<div class="card"><h2>Lấy mã trên máy tính</h2>' +
      '<div class="row" style="align-items:flex-start"><span class="step-n">1</span><span>Mở NT Kido trên máy của con, nhập mật khẩu phụ huynh.</span></div>' +
      '<div class="row" style="align-items:flex-start"><span class="step-n">2</span><span>Vào tab <b>Cài đặt</b> › thẻ <b>Kết nối app điện thoại</b> › bấm <b>Tạo mã ghép</b>.</span></div>' +
      '<div class="row" style="align-items:flex-start"><span class="step-n">3</span><span>Nhập mã 6 ký tự đó vào ô dưới đây. Mã dùng được trong 10 phút. <b>Để nguyên màn hình hiện mã trên máy tính</b> cho tới khi ghép xong.</span></div></div>' +
      '<div class="card">' +
      '<label class="f" for="pcode">Mã ghép<input id="pcode" type="text" class="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7Q 4M2" value="' + h(UI.pcode || '') + '"></label>' +
      '<label class="f" for="pname">Tên điện thoại này<input id="pname" type="text" maxlength="40" placeholder="Ví dụ: Điện thoại của mẹ" value="' + h(UI.pname != null ? UI.pname : (S.pname || '')) + '"></label>' +
      (p && p.msg ? '<div class="note ' + (p.err ? 'red' : 'blue row') + '">' + (p.err ? '' : '<span class="spin"></span>') + '<span>' + h(p.msg) + '</span></div>' : '') +
      '<button class="btn pri" data-act="pair"' + (p && !p.err ? ' disabled' : '') + '>Ghép máy</button>' +
      '<div class="muted">Ghép được nhiều máy của con vào cùng một điện thoại.</div></div>' +
      installHint() + '</div>';
    return top('Thêm máy tính', S.acct ? 'Vào tài khoản ' + h(S.acct.ten) : 'Dành cho phụ huynh', S.links.length || S.tk ? 'list' : '') + body;
  }

  function doPair() {
    var code = (document.getElementById('pcode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var name = (document.getElementById('pname').value || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40) || 'Điện thoại';
    UI.pcode = code; UI.pname = name;
    if (code.length !== 6) { UI.pairing = { err: true, msg: 'Mã ghép có 6 ký tự (chữ và số), xem trên máy tính.' }; render(); return; }
    S.pname = name; save();
    UI.pairing = { msg: 'Đang gửi yêu cầu ghép…' }; render();
    if (link_code[code]) { UI.pairing = { err: true, msg: 'Mã này vừa dùng rồi. Bấm Tạo mã mới trên máy tính.' }; render(); return; }
    ensureKey().then(function () {
      return Promise.all([E.sha256hex('NTKido-code|' + code), E.hmac256hex(code, 'NTKido-pair|' + S.pub + '|' + name)]);
    }).then(function (x) {
      UI.lastCode = code;
      return api('ph_pair', { code: x[0], pub: S.pub, name: name, mac: x[1] });
    }).then(function (r) {
      if (!r.ok) { UI.pairing = { err: true, msg: r.err || 'Chưa ghép được' }; render(); return; }
      UI.pairing = { msg: 'Đang chờ máy tính xác nhận… Máy tính cần đang bật, có mạng và còn hiện mã ghép (thường mất dưới 1 phút).' }; render();
      waitPair(r.ptok, 0);
    });
  }
  function waitPair(ptok, n) {
    setTimeout(function () {
      api('ph_pair_check', { ptok: ptok }).then(function (r) {
        if (r.ok && r.done) {
          var nl = { ptok: ptok, seed: S.seed, pub: S.pub, name: r.name || 'Máy tính', custom: '' };
          S.links.push(nl); save();
          if (S.tk) api('tk_add', { links: [nl], seed: S.seed, pub: S.pub });
          UI.pairing = null; UI.pcode = ''; link_code[UI.lastCode] = 1;
          toast('Đã ghép với ' + (r.name || 'máy tính') + '.');
          go('m', ptok, 'tq');
          return;
        }
        if ((r.ok && r.expired) || n > 60) { UI.pairing = { err: true, msg: 'Máy tính chưa xác nhận. Kiểm tra mã, bấm Tạo mã mới trên máy tính rồi thử lại.' }; render(); return; }
        waitPair(ptok, n + 1);
      });
    }, 3000);
  }

  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; render(); });
  function installHint() {
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (standalone) return '';
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return '<div class="card"><h2>Cài app lên màn hình điện thoại</h2>' +
      (installEvt ? '<button class="btn" data-act="install">Thêm vào màn hình chính</button>' : '') +
      '<div class="muted">' + (ios ? 'iPhone: mở trang này bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên) › <b>Thêm vào MH chính</b>.'
                                   : 'Android: trong Chrome bấm ⋮ (góc trên) › <b>Thêm vào màn hình chính</b> (hoặc Cài đặt ứng dụng).') + '</div></div>';
  }

  // ------------------------------------------------------------ danh sách máy
  function vList() {
    var out = '<div class="top"><div class="grow">' + (S.acct ? '<div class="sub">Chào ' + h(S.acct.ten) + '</div>' : '') + '<h1>Máy tính của con</h1><div class="sub">Cập nhật lúc ' + hm(lastList || Date.now()) + '</div></div>' +
      '<button class="back" data-act="reload" aria-label="Tải lại">' + ico(I.refresh) + '</button>' + (S.acct ? '<button class="avb" data-go="acct" aria-label="Tài khoản" style="background:' + avColor(S.acct.sdt || 'x') + '">' + h(initial(S.acct.ten)) + '</button>' : '') + '</div><div class="wrap">';
    if (!S.tk && S.links.length) out += '<div class="note blue"><b>Chưa có tài khoản.</b> Tạo tài khoản để giữ các máy này khi đổi điện thoại hoặc xóa dữ liệu. <button class="btn link" data-go="migrate">Tạo tài khoản</button></div>';
    if (!S.links.length) out += '<div class="card"><div>Chưa có máy tính nào. Thêm máy tính của con ở dưới.</div></div>';
    S.links.forEach(function (l) {
      var m = M[l.ptok];
      out += '<button class="mach" data-go="m" data-p="' + h(l.ptok) + '"><div class="between"><div class="grow"><div class="nm">' + h(mname(l.ptok)) + '</div>' +
        '<div class="muted">' + (m && m.seen ? (lost(m) ? 'Lần cuối báo lúc ' : 'Báo lúc ') + hm(m.seen) : 'Đang tải…') + (m && m.ver ? ' · NT Kido ' + h(m.ver) : '') + '</div></div>' + pill(m) + '</div>' +
        '<div style="font-size:14px">' + (m ? h(summary(m)) : '') + '</div>' +
        (expired(m) ? '<div class="note red">Hết hạn bản quyền: điều khiển từ điện thoại tạm tắt.</div>' : '') + '</button>';
    });
    out += addCard() +
      '<div class="muted" style="text-align:center">Trạng thái máy cập nhật 1–2 phút một lần.' + (S.tk ? '<br>Đổi điện thoại? Đăng nhập lại là thấy đủ các máy này.' : '') + '</div>' + installHint() + '</div>';
    return out;
  }

  // ------------------------------------------------------------ chi tiết máy
  var TABS = [['tq', 'Tổng quan'], ['lich', 'Lịch dùng máy'], ['web', 'Chặn web'], ['app', 'Chặn ứng dụng'], ['tg', 'Thời gian dùng'], ['nk', 'Nhật ký']];
  function vMachine() {
    var p = V.ptok, m = M[p];
    var sub = m && m.seen ? (lost(m) ? 'Lần cuối báo lúc ' : 'Báo lúc ') + hm(m.seen) : 'Đang tải…';
    var out = top(mname(p), h(sub), 'list', pill(m));
    out += '<nav class="tabs" aria-label="Mục của máy">' + TABS.map(function (t) {
      return '<button class="tab' + (V.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '"' + (V.tab === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</button>';
    }).join('') + '</nav><div class="wrap">';
    if (!m || !m.full) return out + '<div class="card row"><span class="spin"></span><span>Đang tải dữ liệu máy…</span></div></div>';
    if (expired(m)) out += '<div class="note red">Máy này đã hết hạn bản quyền ngày ' + h(m.st.lic.until) + '. Máy vẫn được bảo vệ; điều khiển từ điện thoại tạm tắt. <a href="#" data-go="lic">Gia hạn</a></div>';
    if (lost(m)) out += '<div class="note"><b>Máy đang tắt hoặc mất mạng</b>' + (m.seen ? ' (báo lần cuối lúc ' + hm(m.seen) + ')' : '') + '. Máy vẫn khóa theo giờ đã đặt.<br>Lệnh gửi bây giờ tới khi máy bật lại: lưu lịch, chặn web, chặn ứng dụng còn hiệu lực 24 giờ; khóa, mở, cộng phút, tạm dừng chỉ còn hiệu lực 30 phút.</div>';
    out += pendingBanner(p);
    if (V.tab === 'lich') out += tSchedule(p, m);
    else if (V.tab === 'web') out += tWeb(p, m);
    else if (V.tab === 'app') out += tApps(p, m);
    else if (V.tab === 'tg') out += tUsage(p, m);
    else if (V.tab === 'nk') out += tLog([p]);
    else out += tOverview(p, m);
    return out + '</div>';
  }

  function tOverview(p, m) {
    var st = m.st, dis = expired(m) ? ' disabled' : '', out = '';
    var old = lost(m);
    var rule = st.rule || null;
    if (st.locked && st.kind === 'break') {
      var left = Math.max(0, Math.ceil((st.breakLeft || 0) / 60));
      out += '<div class="card"><div class="muted">Nghỉ còn</div><div class="big">' + left + ' phút</div>' +
        '<div>Bé đã dùng máy liên tục ' + (rule ? rule.use : st.sessionMax) + ' phút, nghỉ ' + (rule ? rule.rest : '') + ' phút' + (rule ? ' theo Lịch ' + rule.idx : '') + '. Nghỉ xong, bé bấm <b>Vào lại</b> để dùng tiếp.</div>' +
        '<div class="note blue">Máy của con đang hiện: "Bạn đã dùng máy liên tục ' + (rule ? rule.use : '') + ' phút. Đứng dậy đi lại, uống nước, nhìn ra xa." – nghỉ tới ' + h(st.breakEnd) + '.</div>' +
        '<button class="btn dark" data-cmd="skipbreak"' + dis + '>Bỏ qua lượt nghỉ</button><div class="muted">Máy mở lại sau khi nhận lệnh, trong 1–2 phút. Lượt bỏ qua được ghi vào Nhật ký.</div></div>';
    } else if (st.locked && st.kind === 'ready') {
      out += '<div class="card"><h2>Nghỉ xong rồi!</h2><div>Máy đang hiện nút <b>Vào lại</b> và chờ bé bấm. Chưa bấm thì máy không tính giờ.</div></div>';
    } else if (st.locked) {
      out += '<div class="card"><div class="muted">Máy đang khóa</div><div style="font-size:22px;font-weight:800">' + h(st.reason) + '</div><div class="muted">' + h(st.sub) + '</div>' +
        '<div class="sec muted">Hôm nay đã dùng <b style="color:var(--ink)">' + dur(st.used) + '</b></div></div>';
    } else if (st.paused) {
      out += '<div class="card"><div class="muted">Tạm dừng bảo vệ tới</div><div class="big">' + h(isoHm(st.pauseUntil)) + '</div><div class="muted">Không khóa giờ, không chặn ứng dụng. Chặn web đen vẫn bật.</div>' +
        '<button class="btn" data-cmd="resume"' + dis + '>Bật lại bảo vệ ngay</button></div>';
    } else if (st.limit > 0) {
      var lt = leftToday(st), all = st.limit + st.bonus, pct = all > 0 ? Math.min(100, Math.round(100 * (st.used / 60) / all)) : 0;
      out += '<div class="card"><div class="between" style="align-items:flex-end"><div><div class="muted">Còn lại hôm nay</div><div class="big">' + mins(lt) + '</div></div>' +
        '<div class="muted" style="text-align:right">Hôm nay đã dùng<br><b style="color:var(--ink);font-size:15px">' + dur(st.used) + '</b></div></div>' +
        '<div class="bar" role="img" aria-label="Đã dùng ' + pct + '%"><div style="width:' + pct + '%"></div></div>' + winLine(st) + nextGrid(st, rule) + '</div>';
    } else {
      out += '<div class="card"><div class="between" style="align-items:flex-end"><div><div class="muted">Hôm nay</div><div style="font-size:26px;font-weight:800;line-height:1.15">Không giới hạn giờ</div></div>' +
        '<div class="muted" style="text-align:right">Hôm nay đã dùng<br><b style="color:var(--ink);font-size:15px">' + dur(st.used) + '</b></div></div>' +
        '<div class="muted">Lịch hôm nay không đặt Tổng tối đa cả ngày, nên không có ô Giờ được dùng hôm nay. Máy khóa khi hết giờ của khung giờ, tới lượt nghỉ' + (st.bed ? ' hoặc tới Giờ ngủ ' + h(st.bed.split('–')[0]) : '') + '.</div>' + winLine(st) + nextGrid(st, rule) + '</div>';
    }
    if (st.unlockUntil && !st.locked && !st.paused) out += '<div class="note green">Đang mở thêm tới ' + h(isoHm(st.unlockUntil)) + ' (phụ huynh mở). Bấm "Hủy mở khóa" để về theo lịch.</div>';
    if (rule && rule.breakOn && !st.locked && !st.paused) {
      var su = st.sessionUsed >= 0 ? st.sessionUsed : 0, rem = Math.max(0, rule.use - su);
      out += '<div class="card"><div class="between"><h2>Nghỉ giải lao</h2><span class="pill p-teal">Bật · ' + rule.use + ' / ' + rule.rest + '</span></div>' +
        '<div>' + (st.sessionUsed >= 0 ? 'Đang dùng liên tục ' + su + ' phút · còn ' + rem + ' phút tới lượt nghỉ ' + rule.rest + ' phút' : 'Chưa bắt đầu phiên dùng liên tục') + '</div>' +
        (st.sessionUsed >= 0 ? '<div class="grid2 muted"><div>Nghỉ lúc <b style="color:var(--ink)">' + addHm(st.now, rem) + '</b></div><div>Vào lại sớm nhất <b style="color:var(--ink)">' + addHm(st.now, rem + rule.rest) + '</b></div></div>' : '') +
        '<button class="btn link" data-go="help">Nghỉ giải lao tính thế nào?</button></div>';
    }
    if (old) out = '<div class="muted cu-note">Số liệu lúc máy báo lần cuối' + (m.seen ? ' (' + hm(m.seen) + (dmy(m.seen) !== dmy(Date.now()) ? ' ' + dmy(m.seen) : '') + ')' : '') + ', không phải bây giờ.</div>' + out.replace(/class="card"/g, 'class="card cu"').replace(/class="note green"/g, 'class="note green cu"');
    if (rule && rule.limit > 0) {
      var v = UI.stepToday != null && UI.stepToday.p === p ? UI.stepToday.v : st.limit + st.bonus;
      out += '<div class="card"><h2>Giờ được dùng hôm nay</h2><div class="step"><button data-today="-15" aria-label="Bớt 15 phút"' + dis + '>−</button><div class="v">' + v + ' phút</div><button data-today="15" aria-label="Thêm 15 phút"' + dis + '>+</button></div>' +
        (UI.stepToday && UI.stepToday.p === p ? '<div class="note blue">Tự gửi ' + v + ' phút hôm nay sau vài giây.</div><div class="grid2"><button class="btn pri" data-act="sendtoday"' + dis + '>Gửi ngay</button><button class="btn" data-act="canceltoday">Thôi, không đổi</button></div>' :
          '<div class="between"><span class="muted">Bấm + / − là máy đổi luôn, chỉ cho hôm nay, mỗi lần 15 phút. Lịch: ' + rule.limit + ' phút.</span>' +
          (st.bonus ? '<button class="btn sm" data-cmd="resetbonus" style="color:var(--teal)"' + dis + '>Bỏ cộng/bớt hôm nay</button>' : '') + '</div>') + '</div>';
    }
    out += '<div class="card"><h2>Khóa / mở</h2><div class="grid2"><button class="btn dark" data-cmd="lock"' + dis + '>Khóa ngay</button><button class="btn" data-cmd="unlock" data-n="30"' + dis + '>Mở 30 phút</button>' +
      '<button class="btn" data-cmd="unlock" data-n="0"' + dis + '>Mở hết hôm nay</button><button class="btn" data-cmd="relock"' + dis + '>Hủy mở khóa, về theo lịch</button></div>' +
      '<div class="muted">"Mở" dùng khi máy đang khóa vì hết giờ, giờ ngủ, giờ học, ngoài khung giờ hoặc đang nghỉ giải lao.</div></div>';
    out += '<div class="card"><h2>Tạm dừng bảo vệ</h2><div class="grid2">' +
      (st.paused ? '<button class="btn" data-cmd="resume"' + dis + '>Bật lại bảo vệ</button>' : '<button class="btn" data-cmd="pause" data-n="30"' + dis + '>Tạm dừng 30 phút</button>') +
      '<button class="btn" data-cmd="pause" data-n="120"' + dis + '>Tạm dừng 2 giờ</button></div><div class="muted">Trong lúc tạm dừng, chặn web đen vẫn bật.</div></div>';
    if (st.games && st.games.length) {
      out += '<div class="card"><h2>Game hôm nay</h2>' + st.games.map(function (g) {
        var left = Math.max(0, g[2] - Math.round(g[1] / 60));
        return '<div class="between sec"><div><b>' + h(g[0]) + '</b><div class="muted">đã chơi ' + dur(g[1]) + ' · còn ' + left + ' phút</div></div><button class="btn sm" data-cmd="appbonus" data-n="15" data-s="' + h(g[0]) + '"' + dis + '>+15 phút</button></div>';
      }).join('') + '</div>';
    }
    out += '<div class="card"><h2>Thông tin máy tính này</h2><div class="muted">Tên trên máy: ' + h(m.name || '') + ' · Mã máy ' + h(m.mid) + ' · NT Kido ' + h(m.ver) + '</div><div class="grid2"><button class="btn" data-act="rename">Đổi tên hiện trên app</button><button class="btn warn" data-act="unpair">Gỡ ghép máy này</button></div></div>';
    return out;
  }
  // 1.2.2: khung giờ đang dùng có tối đa riêng
  function winLine(st) {
    if (!(st.winLimit > 0) || !st.win) return '';
    var all = st.winLimit + (st.bonus || 0), u = Math.min(st.winUsed || 0, all);
    return '<div class="sec muted">Khung ' + h(st.win) + ': đã dùng <b style="color:var(--ink)">' + mins(u) + '</b> / ' + mins(all) + ' · còn ' + mins(Math.max(0, all - u)) + '</div>';
  }

  function nextGrid(st, rule) {
    var a = '', b = '';
    if (rule && rule.breakOn && st.sessionUsed >= 0) { var r = Math.max(0, rule.use - st.sessionUsed); a = '<div><div class="muted">Nghỉ giải lao tiếp theo</div><b>' + addHm(st.now, r) + ' (sau ' + r + ' phút)</b></div>'; }
    if (st.lockAt && st.nextKind === 'lock') b = '<div><div class="muted">Khóa máy lúc</div><b>' + h(st.lockAt) + ', ' + h(st.nextWhy) + '</b></div>';
    return a || b ? '<div class="grid2 sec">' + (a || '<div></div>') + b + '</div>' : '';
  }

  // ------------------------------------------------------------ lịch theo từng khoảng giờ (1.2.2)
  // Giống hệt Rule.NormalizeRule / FixCompat trong NT Kido (Common.cs); trước khi gửi luôn gọi fixCompat. DayMax = Tổng tối đa cả ngày; Limit và nghỉ giải lao
  // của lịch là ô cho máy bản cũ (≤ 1.2.1): tổng tối đa (hoặc tổng tối đa các khoảng) và nghỉ giải lao chặt nhất.
  function ci(v, lo, hi, def) { v = v == null || v === '' || isNaN(+v) ? def : Math.round(+v); return v < lo ? lo : v > hi ? hi : v; }
  function hmv(s) { var m = /^(\d{1,2})[:h.]?(\d{0,2})$/.exec(String(s || '').trim()); if (!m) return -1; var a = +m[1], b = m[2] ? +m[2] : 0; if (a > 24 || b > 59) return -1; if (a === 24) { a = 23; b = 59; } return a * 60 + b; }
  function compatLimit(r) {
    if (r.DayMax > 0) return r.DayMax;
    if (r.Wins.length && r.Wins.every(function (w) { return w.Limit > 0; })) return Math.min(1440, r.Wins.reduce(function (a, w) { return a + w.Limit; }, 0));
    return 0;
  }
  function brkOf(r) {
    var on = r.Wins.filter(function (w) { return w.BreakOn; });
    return { on: on.length > 0, use: on.length ? Math.min.apply(null, on.map(function (w) { return w.BreakUse; })) : 60, rest: on.length ? Math.max.apply(null, on.map(function (w) { return w.BreakRest; })) : 15 };
  }
  function fixCompat(r) {
    r.Limit = compatLimit(r);
    if (!r.Wins.length) return r;
    var b = brkOf(r); r.BreakOn = b.on; r.BreakUse = b.use; r.BreakRest = b.rest;
    return r;
  }
  function normRule(r) {
    r.Days = r.Days && r.Days.length === 7 ? r.Days : [false, false, false, false, false, false, false];
    r.Wins = (r.Wins || []).filter(function (w) { return w && hmv(w.From) >= 0 && hmv(w.To) >= 0 && hmv(w.From) !== hmv(w.To); });
    r.Limit = ci(r.Limit, 0, 1440, 0); r.BreakOn = !!r.BreakOn;
    r.BreakUse = ci(r.BreakUse, 15, 240, 60); r.BreakRest = ci(r.BreakRest, 15, 120, 15);
    if (r.DayMax == null || r.DayMax < 0) {
      r.DayMax = r.Limit;   // lịch kiểu cũ: giữ nguyên hành vi
      r.Wins.forEach(function (w) { w.Limit = 0; w.BreakOn = r.BreakOn; w.BreakUse = r.BreakUse; w.BreakRest = r.BreakRest; });
    }
    r.DayMax = ci(r.DayMax, 0, 1440, 0);
    r.Wins.forEach(function (w) { w.Limit = ci(w.Limit, 0, 1440, 0); w.BreakOn = !!w.BreakOn; w.BreakUse = ci(w.BreakUse, 15, 240, 60); w.BreakRest = ci(w.BreakRest, 15, 120, 15); });
    return fixCompat(r);
  }
  function verLt(a, b) {
    var x = String(a || '0').split('.'), y = String(b || '0').split('.');
    for (var i = 0; i < 3; i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d < 0; }
    return false;
  }
  if (typeof window !== 'undefined') window.NTKidoLich = { normRule: normRule, fixCompat: fixCompat, verLt: verLt };

  // ------------------------------------------------------------ nháp cài đặt
  function draft(p, sec) {
    var d = DRAFT[p];
    if (!d || d.sec !== sec) {
      d = DRAFT[p] = { sec: sec, cfg: JSON.parse(JSON.stringify(M[p].cfg || {})), dirty: false };
      if (sec === 'schedule') (d.cfg.Rules = d.cfg.Rules || []).forEach(normRule);
    }
    return d;
  }
  function saveBar(p, sec, label) {
    var d = DRAFT[p], dis = expired(M[p]) ? ' disabled' : '';
    return '<div class="sticky"><button class="btn pri" data-act="save" data-s="' + sec + '"' + dis + '>' + label + (d && d.dirty ? ' (có thay đổi)' : '') + '</button>' +
      (d && d.dirty ? '<button class="btn link" data-act="undo">Bỏ thay đổi</button>' : '') + '<div class="muted" style="text-align:center">Máy nhận trong 1–2 phút sau khi lưu.</div></div>';
  }
  function stepper(key, v, unit, small) {
    return '<div class="step' + (small ? ' s' : '') + '"><button data-st="' + key + '" data-d="-1" aria-label="Bớt">−</button><div class="v">' + v + '</div><button data-st="' + key + '" data-d="1" aria-label="Thêm">+</button></div>';
  }
  // Chọn giờ kiểu 24 giờ (ô giờ của điện thoại hay hiện SA/CH và bị cắt chữ)
  function tsel(attrs, val, label) {
    var p = String(val || '00:00').split(':'), hh = +p[0] || 0, mm = +p[1] || 0, o = '';
    for (var i = 0; i < 24; i++) o += '<option value="' + i + '"' + (i === hh ? ' selected' : '') + '>' + ('0' + i).slice(-2) + '</option>';
    var m2 = '', mins = []; for (var j = 0; j < 60; j += 5) mins.push(j); if (mins.indexOf(mm) < 0) { mins.push(mm); mins.sort(function (a, b) { return a - b; }); }
    mins.forEach(function (j) { m2 += '<option value="' + j + '"' + (j === mm ? ' selected' : '') + '>' + ('0' + j).slice(-2) + '</option>'; });
    return '<span class="tsel" ' + attrs + '><select data-tp="h" aria-label="' + h(label) + ': giờ">' + o + '</select><b>:</b><select data-tp="m" aria-label="' + h(label) + ': phút">' + m2 + '</select></span>';
  }
  function sw(id, on, label) { return '<label class="sw"><input type="checkbox" id="' + id + '" data-sw="' + id + '"' + (on ? ' checked' : '') + '><span></span><b class="sr">' + h(label) + '</b></label>'; }

  // ------------------------------------------------------------ Lịch
  function brkBlock(key, o, label) {
    return '<div class="between" style="margin-top:6px"><span>Nghỉ giải lao</span>' + sw('b' + key, o.BreakOn, label) + '</div>' +
      (o.BreakOn ? '<div class="grid2" style="margin-top:6px"><div><div class="muted small">Dùng liên tục</div>' + stepper('u' + key, o.BreakUse + ' phút', '', true) + '</div>' +
        '<div><div class="muted small">thì nghỉ</div>' + stepper('r' + key, o.BreakRest + ' phút', '', true) + '</div></div>' : '<div class="muted small">Tắt – dùng liên tục được</div>');
  }
  function tSchedule(p, m) {
    var c = draft(p, 'schedule').cfg, out = '<div class="muted">Mỗi lịch áp dụng cho các ngày đã chọn; mỗi khoảng giờ có tối đa và nghỉ giải lao riêng. Ngày không thuộc lịch nào: được dùng tự do.</div>';
    if (m && m.ver && verLt(m.ver, '1.2.2'))
      out += '<div class="note blue">Máy này đang chạy NT Kido ' + h(m.ver) + '. Tối đa và nghỉ giải lao riêng từng khoảng giờ cần NT Kido 1.2.2 trở lên (máy tự cập nhật). Trước khi cập nhật, máy áp chung cho cả ngày: tổng tối đa (hoặc cộng tối đa các khoảng) và mức nghỉ giải lao chặt nhất.</div>';
    var rules = c.Rules || [];
    rules.forEach(function (r, i) {
      out += '<div class="card"><div class="between"><h2>Lịch ' + (i + 1) + '</h2><button class="btn sm warn" data-r="del" data-i="' + i + '">Xóa lịch</button></div>' +
        '<div class="muted" style="font-weight:600">Ngày áp dụng</div><div class="days">' + DAYS.map(function (d) {
          var other = rules.some(function (x, j) { return j !== i && x.Days[d]; });
          return '<button data-r="day" data-i="' + i + '" data-d="' + d + '" class="' + (r.Days[d] ? 'on' : other ? 'used' : '') + '" aria-pressed="' + !!r.Days[d] + '"' + (other ? ' title="Đang thuộc lịch khác"' : '') + '>' + dshort(d) + '</button>';
        }).join('') + '</div>' +
        '<div class="muted" style="font-weight:600">Được dùng trong giờ</div>' +
        (r.Wins.length ? r.Wins.map(function (w, k) {
          var key = i + '_' + k;
          return '<div class="sec" style="border:1px solid var(--line,#dde2ec);border-radius:10px;padding:8px 10px">' +
            '<div class="row">' + tsel('id="w' + i + 'a' + k + '" data-w="from" data-i="' + i + '" data-k="' + k + '"', w.From, 'Từ') + '<span>–</span>' +
            tsel('id="w' + i + 'b' + k + '" data-w="to" data-i="' + i + '" data-k="' + k + '"', w.To, 'Đến') + '<button class="btn sm" data-r="delwin" data-i="' + i + '" data-k="' + k + '" aria-label="Bỏ khoảng giờ">×</button></div>' +
            '<div class="muted small" style="margin-top:6px">Tối đa trong khoảng này</div>' + stepper('wl' + key, w.Limit > 0 ? mins(w.Limit) : 'Không giới hạn', '', true) +
            brkBlock('w' + key, w, 'Nghỉ giải lao khoảng ' + w.From + '–' + w.To) + '</div>';
        }).join('') : '<div class="sec" style="border:1px solid var(--line,#dde2ec);border-radius:10px;padding:8px 10px"><div class="row"><span class="pill p-teal">Cả ngày</span></div>' +
          brkBlock('a' + i, r, 'Nghỉ giải lao lịch ' + (i + 1)) + '</div>') +
        '<button class="btn sm" data-r="addwin" data-i="' + i + '" style="align-self:flex-start">+ Thêm khoảng giờ</button>' +
        '<div class="sec"><div class="muted" style="font-weight:600;margin-bottom:6px">Tổng tối đa cả ngày</div>' + stepper('lim' + i, r.DayMax > 0 ? mins(r.DayMax) : 'Không giới hạn') +
        '<div class="muted small" style="margin-top:4px">Cộng chung mọi khoảng giờ, bước 15 phút. Bớt tới hết = Không giới hạn.</div>' +
        '<button class="btn link" data-go="help" style="align-self:flex-start">Nghỉ giải lao tính thế nào?</button></div></div>';
    });
    out += '<button class="btn" data-r="add">+ Thêm lịch</button>';
    out += '<div class="card"><div class="between"><div><h2>Giờ ngủ</h2><div class="muted">khóa máy mỗi ngày</div></div>' + sw('bed', c.BedOn, 'Giờ ngủ') + '</div>' +
      (c.BedOn ? '<div class="grid2"><div class="f">Từ' + tsel('id="bedf" data-f="BedFrom"', c.BedFrom, 'Giờ ngủ từ') + '</div><div class="f">Đến (sáng hôm sau)' + tsel('id="bedt" data-f="BedTo"', c.BedTo, 'Giờ ngủ đến') + '</div></div>' : '') + '</div>';
    out += '<div class="card"><div class="between"><div><h2>Giờ học</h2><div class="muted">' + (c.StudyOn ? 'Đang bật' : 'Đang tắt') + '</div></div>' + sw('study', c.StudyOn, 'Giờ học') + '</div>' +
      (c.StudyOn ? '<div class="grid2"><div class="f">Từ' + tsel('id="stf" data-f="StudyFrom"', c.StudyFrom, 'Giờ học từ') + '</div><div class="f">Đến' + tsel('id="stt" data-f="StudyTo"', c.StudyTo, 'Giờ học đến') + '</div></div>' +
        '<div class="muted" style="font-weight:600">Các ngày học</div><div class="days">' + DAYS.map(function (d) {
          return '<button data-r="sday" data-d="' + d + '" class="' + (c.StudyDays[d] ? 'on' : '') + '" aria-pressed="' + !!c.StudyDays[d] + '">' + dshort(d) + '</button>';
        }).join('') + '</div>' : '') + '</div>';
    return out + saveBar(p, 'schedule', 'Lưu lịch');
  }

  // ------------------------------------------------------------ Web
  function tWeb(p, m) {
    var c = draft(p, 'web').cfg;
    function tags(key, list) {
      return '<div class="chips">' + (list || []).map(function (d, i) { return '<span class="tag">' + h(d) + '<button data-tagdel="' + key + '" data-i="' + i + '" aria-label="Bỏ ' + h(d) + '">×</button></span>'; }).join('') + '</div>';
    }
    return '<div class="card"><div class="between"><h2>Chặn web đen</h2><span class="pill p-green">luôn bật</span></div>' +
      '<div class="muted" style="font-weight:600">Mức chặn</div>' +
      '<div class="seg"><button data-filter="family" class="' + (c.Filter !== 'basic' ? 'on' : '') + '">Mức Gia đình · Khuyên dùng</button><button data-filter="basic" class="' + (c.Filter === 'basic' ? 'on' : '') + '">Mức Cơ bản</button></div></div>' +
      '<div class="card"><h2>Chặn thêm theo nhóm</h2>' +
      [['BlockSocial', 'Mạng xã hội'], ['BlockGames', 'Web game'], ['BlockVideo', 'YouTube và web video']].map(function (x) {
        return '<div class="between sec"><span>' + x[1] + '</span>' + sw(x[0], c[x[0]], x[1]) + '</div>';
      }).join('') + '</div>' +
      '<div class="card"><h2>Chặn thêm trang web</h2><div class="row"><input type="text" id="addBlock" placeholder="ví dụ tiktok.com" autocapitalize="off" spellcheck="false"><button class="btn sm" data-tagadd="BlockSites" data-src="addBlock">Thêm</button></div>' + tags('BlockSites', c.BlockSites) + '</div>' +
      '<div class="card"><h2>Luôn cho phép</h2><div class="row"><input type="text" id="addAllow" placeholder="ví dụ olm.vn" autocapitalize="off" spellcheck="false"><button class="btn sm" data-tagadd="AllowSites" data-src="addAllow">Thêm</button></div>' + tags('AllowSites', c.AllowSites) +
      '<div class="muted small">Trang trong danh sách này không bị chặn theo nhóm hay danh sách chặn thêm. Web đen vẫn bị chặn.</div></div>' + saveBar(p, 'web', 'Lưu');
  }
  function cleanDomain(s) {
    s = String(s || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[\/?#:].*$/, '').replace(/^www\./, '');
    return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(s) ? s : '';
  }

  // ------------------------------------------------------------ Ứng dụng
  var GROUP = { game: 'Game', web: 'Trình duyệt', hoc: 'Học tập / văn phòng', chat: 'Nhắn tin', khac: 'Ứng dụng' };
  function tApps(p, m) {
    var c = draft(p, 'apps').cfg, apps = c.Apps || [], dis = expired(m) ? ' disabled' : '';
    var games = {}; (m.st.games || []).forEach(function (g) { games[g[0]] = g; });
    var out = '<div class="card"><h2>Game, ứng dụng đã chọn (' + apps.length + ')</h2>';
    if (!apps.length) out += '<div class="muted">Chưa chọn. Tick ứng dụng ở danh sách dưới để chặn hoặc giới hạn giờ.</div>';
    apps.forEach(function (a, i) {
      var g = games[a.Name];
      out += '<div class="sec" style="display:flex;flex-direction:column;gap:8px"><div class="between"><b>' + h(a.Name) + '</b><button class="btn sm" data-appdel="' + i + '" aria-label="Bỏ ' + h(a.Name) + '">×</button></div>' +
        '<div class="seg"><button data-appmode="0" data-i="' + i + '" class="' + (a.Limit > 0 ? '' : 'on') + '">Chặn hẳn</button><button data-appmode="1" data-i="' + i + '" class="' + (a.Limit > 0 ? 'on' : '') + '">Giới hạn giờ</button></div>' +
        (a.Limit > 0 ? '<div class="row"><span class="muted" style="flex:none">Mỗi ngày</span><div class="grow">' + stepper('app' + i, a.Limit + ' phút', '', true) + '</div></div>' +
          (g ? '<div class="between"><span class="muted">Hôm nay đã chơi ' + dur(g[1]) + ' · còn ' + Math.max(0, g[2] - Math.round(g[1] / 60)) + ' phút</span><button class="btn sm" data-cmd="appbonus" data-n="15" data-s="' + h(a.Name) + '"' + dis + '>+15 phút hôm nay</button></div>' : '') : '') + '</div>';
    });
    out += '</div>';
    var al = m.apps && m.apps.list || [];
    var chosen = {}; apps.forEach(function (a) { (a.Exes || []).forEach(function (e) { chosen[e] = 1; }); });
    var q = UI.appq.toLowerCase(), runN = al.filter(function (x) { return x[2]; }).length;
    var shown = al.filter(function (x) {
      if (UI.appf === 'run' && !x[2]) return false;
      if (UI.appf === 'game' && x[3] !== 'game') return false;
      return !q || (x[0] + ' ' + x[1]).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return (b[2] - a[2]) || ((chosen[b[1]] ? 1 : 0) - (chosen[a[1]] ? 1 : 0)) || a[0].localeCompare(b[0], 'vi'); });
    var lim = UI.appAll ? shown.length : 30;
    out += '<div class="card"><h2>Ứng dụng trên máy của con</h2><div class="muted">Máy tính tự gửi lên danh sách app đã cài và đang chạy. Tick để thêm vào danh sách đã chọn ở trên.</div>' +
      '<div class="muted small">' + (m.apps ? 'Cập nhật danh sách lúc ' + h(m.apps.at) + ' · ' + al.length + ' ứng dụng' : 'Máy chưa gửi danh sách (phần mềm trên màn hình của con cần đang chạy).') + '</div>' +
      '<div style="position:relative"><label for="appq" class="sr">Tìm ứng dụng</label><input id="appq" type="search" placeholder="Tìm ứng dụng" value="' + h(UI.appq) + '" style="padding-left:40px"><span style="position:absolute;left:12px;top:12px;color:var(--mut)">' + ico(I.search, 18) + '</span></div>' +
      '<div class="chips"><button class="chip' + (UI.appf === 'all' ? ' on' : '') + '" data-appf="all">Tất cả</button><button class="chip' + (UI.appf === 'run' ? ' on' : '') + '" data-appf="run">Đang chạy (' + runN + ')</button><button class="chip' + (UI.appf === 'game' ? ' on' : '') + '" data-appf="game">Game</button></div>' +
      '<div class="list">' + shown.slice(0, lim).map(function (x) {
        var on = !!chosen[x[1]];
        return '<label class="li"><span class="av" aria-hidden="true" style="background:' + avColor(x[0]) + '">' + h((x[0] || '?').charAt(0).toUpperCase()) + '</span>' +
          '<span class="grow" style="display:flex;flex-direction:column;gap:2px"><span class="row" style="gap:6px;flex-wrap:wrap"><span style="font-weight:600">' + h(x[0]) + '</span>' +
          (x[2] ? '<span class="pill p-green" style="font-size:11px;padding:2px 7px">Đang chạy</span>' : '') + '</span><span class="muted small">' + h(GROUP[x[3]] || 'Ứng dụng') + (on ? ' · đã chọn' : '') + ' · ' + h(x[1]) + '.exe</span></span>' +
          '<input type="checkbox" data-apptick="' + h(x[1]) + '" data-nm="' + h(x[0]) + '"' + (on ? ' checked' : '') + ' aria-label="Chọn ' + h(x[0]) + '"></label>';
      }).join('') + '</div>' +
      (shown.length > lim ? '<button class="btn link" data-act="appall">Xem thêm ' + (shown.length - lim) + ' ứng dụng</button>' : '') +
      '<button class="btn" data-cmd="refreshapps"' + dis + '>' + ico(I.refresh, 18) + ' Làm mới danh sách</button><div class="muted small">Máy gửi lên trong 1–2 phút.</div>' +
      '<div class="muted small">Giới hạn mỗi ngày 5–600 phút, bước 5. Máy báo trước cho con khi sắp hết giờ chơi.</div></div>' +
      '<div class="card"><div class="between"><div><h2>Khóa công cụ hệ thống</h2><div class="muted">Task Manager, Registry, PowerShell, CMD…</div></div>' + sw('LockTools', c.LockTools, 'Khóa công cụ hệ thống') + '</div></div>' +
      saveBar(p, 'apps', 'Lưu');
    return out;
  }

  // ------------------------------------------------------------ Thời gian dùng
  function tUsage(p, m) {
    var days = (m.use && m.use.days) || [];
    var today = (m.st && m.st.date) || '', cfg = m.cfg || {};
    var pick = [];
    if (UI.period === 'custom' && UI.from && UI.to) pick = days.filter(function (d) { return d[0] >= UI.from && d[0] <= UI.to; });
    else if (UI.period === 'week' || UI.period === 'month') {
      var t = new Date(today + 'T00:00:00'), start;
      if (UI.period === 'week') { start = new Date(t); start.setDate(t.getDate() - ((t.getDay() + 6) % 7)); }
      else start = new Date(t.getFullYear(), t.getMonth(), 1);
      var sk = start.getFullYear() + '-' + ('0' + (start.getMonth() + 1)).slice(-2) + '-' + ('0' + start.getDate()).slice(-2);
      pick = days.filter(function (d) { return d[0] >= sk && d[0] <= today; });
    } else pick = days.slice(-7);
    var total = pick.reduce(function (a, d) { return a + d[1]; }, 0), avg = pick.length ? total / pick.length : 0;
    var max = Math.max.apply(null, pick.map(function (d) { return d[1]; }).concat([3600]));
    function ruleOf(key) { var d = new Date(key + 'T00:00:00').getDay(), rs = cfg.Rules || []; for (var i = 0; i < rs.length; i++) if (rs[i].Days[d]) return i; return -1; }
    var RC = ['#0F766E', '#1E5AA8', '#7C3AED', '#B45309'];
    var out = '<div class="chips">' + [['7', '7 ngày qua'], ['week', 'Tuần này'], ['month', 'Tháng này'], ['custom', 'Tùy chỉnh']].map(function (x) {
      return '<button class="chip' + (UI.period === x[0] ? ' on' : '') + '" data-period="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
    if (UI.period === 'custom') out += '<div class="card grid2"><label class="f" for="uf">Từ ngày<input type="date" id="uf" data-u="from" value="' + h(UI.from) + '" min="' + h(days.length ? days[0][0] : '') + '" max="' + h(today) + '"></label>' +
      '<label class="f" for="ut">Đến ngày<input type="date" id="ut" data-u="to" value="' + h(UI.to) + '" min="' + h(days.length ? days[0][0] : '') + '" max="' + h(today) + '"></label><div class="muted small" style="grid-column:1/3">Xem được 62 ngày gần nhất.</div></div>';
    out += '<div class="grid2"><div class="card"><div class="muted">Tổng ' + pick.length + ' ngày</div><div style="font-size:24px;font-weight:800">' + dur(total) + '</div></div>' +
      '<div class="card"><div class="muted">Trung bình/ngày</div><div style="font-size:24px;font-weight:800">' + dur(avg) + '</div></div></div>';
    var shownDays = pick.length > 14 ? pick.slice(-14) : pick;
    out += '<div class="card"><h2>Phút dùng mỗi ngày' + (pick.length > 14 ? ' (14 ngày cuối)' : '') + '</h2><div class="chart" role="img" aria-label="Biểu đồ phút dùng mỗi ngày">' + shownDays.map(function (d) {
      var mm = Math.round(d[1] / 60), ri = ruleOf(d[0]), isT = d[0] === today, dd = new Date(d[0] + 'T00:00:00');
      return '<div class="c"><b>' + mm + '</b><div style="height:' + Math.max(3, Math.round(120 * d[1] / max)) + 'px;background:' + (isT ? '#F59E0B' : ri >= 0 ? RC[ri % 4] : '#9AA9A6') + '"></div><span>' + (isT ? 'Nay' : dshort(dd.getDay())) + '</span></div>';
    }).join('') + '</div><div class="chips small">' + (cfg.Rules || []).map(function (r, i) {
      return '<span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:3px;background:' + RC[i % 4] + ';display:inline-block"></i>Lịch ' + (i + 1) + (r.Limit > 0 ? ' (tối đa ' + r.Limit + ')' : ' (không giới hạn)') + '</span>';
    }).join('') + '<span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:3px;background:#F59E0B;display:inline-block"></i>Hôm nay</span></div></div>';
    var ta = (m.use && m.use.apps) || [];
    if (ta.length) out += '<div class="card"><h2>Ứng dụng dùng nhiều (62 ngày)</h2>' + ta.slice(0, 8).map(function (a) { return '<div class="between sec"><span>' + h(a[0]) + '</span><b>' + dur(a[1]) + '</b></div>'; }).join('') + '</div>';
    out += '<button class="btn link" data-tab="nk">Xem Nhật ký của máy này</button>';
    return out;
  }

  // ------------------------------------------------------------ Nhật ký
  function evRows(ptoks) {
    var rows = [];
    ptoks.forEach(function (p) {
      var m = M[p], nm = mname(p);
      ((m && m.ev) || []).forEach(function (e) {
        var t = e[0].replace(' ', 'T');
        if (/ – từ /.test(e[2]) && (CMDS[p] || []).length) return;   // lệnh điện thoại: hiện ở dòng lệnh bên dưới
        rows.push({ key: t, day: t.slice(0, 10), time: t.slice(11, 16), title: e[2], sub: nm + ' · ' + e[1], tag: e[1] === 'can thiệp' ? ['Can thiệp', 'p-amber'] : e[1] === 'khóa' ? ['Khóa', 'p-red'] : null });
      });
      (CMDS[p] || []).forEach(function (c) {
        var b = null; try { b = JSON.parse(c.body); } catch (x) { b = { act: c.act }; }
        var d = new Date(c.at), key = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + 'T' + hm(c.at);
        rows.push({ key: key, day: key.slice(0, 10), time: hm(c.at), title: labelOf(b), sub: nm + ' · từ ' + (c.pname || 'điện thoại') + (c.state === 'xong' && c.done ? ' · máy nhận lúc ' + hm(c.done) : c.state === 'loi' ? ' · ' + c.res : ''),
          tag: c.state === 'cho' ? ['Chờ máy nhận', 'p-blue'] : c.state === 'xong' ? ['Đã nhận', 'p-green'] : ['Không làm', 'p-red'] });
      });
    });
    rows.sort(function (a, b) { return a.key < b.key ? 1 : a.key > b.key ? -1 : 0; });
    return rows;
  }
  function tLog(ptoks) {
    var rows = evRows(ptoks).slice(0, 150), out = '<div class="card">', day = '';
    if (!rows.length) return '<div class="card muted">Chưa có nhật ký.</div>';
    var today = new Date(), tk = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    rows.forEach(function (r) {
      if (r.day !== day) {
        day = r.day; var p = day.split('-');
        out += '<div class="dayh">' + (day === tk ? 'HÔM NAY, ' : '') + p[2] + '/' + p[1] + '/' + p[0] + '</div>';
      }
      out += '<div class="ev"><div class="t">' + h(r.time) + '</div><div class="grow"><div style="font-weight:600">' + h(r.title) + '</div><div class="muted">' + h(r.sub) + '</div></div>' +
        (r.tag ? '<span class="pill ' + r.tag[1] + '" style="align-self:flex-start;font-size:11px">' + h(r.tag[0]) + '</span>' : '') + '</div>';
    });
    return out + '</div>';
  }
  function vLog() {
    var ps = UI.logf === 'all' ? S.links.map(function (l) { return l.ptok; }) : [UI.logf];
    var out = top('Nhật ký', '', '') + '<div class="wrap"><div class="chips"><button class="chip' + (UI.logf === 'all' ? ' on' : '') + '" data-logf="all">Tất cả máy</button>' +
      S.links.map(function (l) { return '<button class="chip' + (UI.logf === l.ptok ? ' on' : '') + '" data-logf="' + h(l.ptok) + '">' + h(mname(l.ptok)) + '</button>'; }).join('') + '</div>';
    if (!S.links.length) return out + '<div class="card muted">Chưa ghép máy nào.</div></div>';
    return out + tLog(ps) + '</div>';
  }

  // ------------------------------------------------------------ Bản quyền
  function vLic() {
    var out = top('Bản quyền', 'Key bán theo năm, mỗi key gắn với mã của một máy.', '') + '<div class="wrap">';
    S.links.forEach(function (l) {
      var m = M[l.ptok], lic = m && m.st && m.st.lic;
      if (!lic) { out += '<div class="card"><b>' + h(mname(l.ptok)) + '</b><div class="muted">Đang tải…</div></div>'; return; }
      var ex = lic.state === 'expired', key = lic.kind === 'key';
      out += '<div class="card"><div class="between"><h2>' + h(mname(l.ptok)) + '</h2><span class="pill ' + (ex ? 'p-red' : key ? 'p-green' : 'p-teal') + '"><i></i>' + (ex ? 'Hết hạn' : key ? 'Còn hạn' : 'Miễn phí') + '</span></div>' +
        '<div>' + (ex ? 'Hết hạn ngày ' + h(lic.until) : (key ? 'Hạn tới ' : 'Dùng miễn phí tới ') + h(lic.until) + ' · còn ' + lic.days + ' ngày') + '</div>' +
        '<div class="muted">Mã máy <b style="color:var(--ink);letter-spacing:.04em">' + h(lic.machine) + '</b></div>' +
        (ex ? '<div class="note">Máy vẫn được bảo vệ: giờ dùng, màn hình khóa và mật khẩu phụ huynh chạy như cũ.<br>Điều khiển từ điện thoại tạm tắt cho máy này. Máy tính hiện lời nhắc gia hạn mỗi ngày một lần.</div>' : '') +
        '<div class="grid2"><a class="btn' + (ex ? ' pri' : '') + '" href="' + ZALO + '" target="_blank" rel="noopener">Nhắn Zalo ' + (ex ? 'gia hạn' : 'mua key') + '</a><button class="btn" data-copy="' + h(lic.machine) + '">Chép mã máy</button></div></div>';
    });
    out += '<div class="muted" style="padding:4px 2px">Gia hạn: gửi mã máy cho anh Nghi qua Zalo 0938 084 583. Key mới nhập trên máy tính, ở Cài đặt › Bản quyền. Miễn phí tới 01/05/2027.</div>' +
      '<div class="muted small" style="text-align:center;padding:12px">NT Kido · © Nghi Trần Software</div></div>';
    return out;
  }

  // ------------------------------------------------------------ Hướng dẫn nghỉ giải lao
  function vHelp() {
    var back = V.ptok ? 'm' : 'list';
    var st = [['Bé dùng liên tục 60 phút', 'Đồng hồ đếm khi bé đang dùng máy. Ví dụ 19:15 tới 20:15.'],
      ['Máy khóa, hiện màn nghỉ 15 phút', '"Bạn đã dùng máy liên tục 60 phút. Đứng dậy đi lại, uống nước, nhìn ra xa." 20:15 tới 20:30.'],
      ['Nghỉ xong rồi!', 'Máy hiện nút Vào lại và chờ. Bé chưa bấm thì máy không tính giờ, để bao lâu cũng được.'],
      ['Bé bấm Vào lại, tính 60 phút mới', 'Ví dụ 21:00 bé mới quay lại thì 60 phút mới tính từ 21:00. Tới Giờ ngủ thì máy khóa theo Giờ ngủ.']];
    return '<div class="top"><button class="back" data-go="' + back + '" data-p="' + h(V.ptok) + '" data-t="tq" aria-label="Quay lại">' + ico(I.back, 24) + '</button><div class="grow"><h1>Nghỉ giải lao tính thế nào?</h1></div></div>' +
      '<div class="wrap"><div class="muted">Ví dụ lịch Không giới hạn giờ, bật nghỉ giải lao: dùng liên tục 60 phút thì nghỉ 15 phút.</div><div class="card">' +
      st.map(function (x, i) { return '<div class="row" style="align-items:flex-start"><span class="step-n">' + (i + 1) + '</span><div><b>' + h(x[0]) + '</b><div class="muted">' + h(x[1]) + '</div></div></div>'; }).join('') + '</div>' +
      '<div class="note blue">Bé tự rời máy đủ 15 phút giữa chừng cũng được tính là đã nghỉ. Lần dùng sau đếm lại 60 phút từ đầu.</div>' +
      '<div class="note">Phụ huynh bỏ qua lượt nghỉ bằng mật khẩu trên máy, hoặc nút Bỏ qua lượt nghỉ trên điện thoại. Mỗi lượt đều ghi vào Nhật ký.</div></div>';
  }

  // ------------------------------------------------------------ thao tác
  var todayT = null;
  function sendToday(p) {
    clearTimeout(todayT);
    if (!UI.stepToday || UI.stepToday.p !== p) return;
    var v = UI.stepToday.v; UI.stepToday = null; send(p, 'settoday', v); render();
  }
  // Hộp thoại trong app (thay hộp thoại mặc định của trình duyệt). Trả về: true/false, hoặc chữ đã gõ / null.
  function dlg(o) {
    return new Promise(function (res) {
      var bg = document.createElement('div'); bg.className = 'dlg-bg';
      bg.innerHTML = '<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgt"><h2 id="dlgt">' + h(o.title) + '</h2>' + (o.text ? '<div class="muted">' + h(o.text) + '</div>' : '') +
        (o.input != null ? '<input type="' + (o.type || 'text') + '" id="dlgi" maxlength="' + (o.max || 40) + '"' + (o.num ? ' inputmode="numeric" pattern="[0-9]*"' : '') + ' value="' + h(o.input) + '" placeholder="' + h(o.ph || '') + '">' : '') +
        (o.one ? '<button class="btn pri" data-d="1">' + h(o.ok || 'Đã hiểu') + '</button></div>' :
        '<div class="grid2"><button class="btn" data-d="0">Thôi</button><button class="btn ' + (o.danger ? 'danger' : 'pri') + '" data-d="1">' + h(o.ok || 'Đồng ý') + '</button></div></div>');
      function done(v) { document.removeEventListener('keydown', key); bg.remove(); res(v); }
      function key(e) { if (e.key === 'Escape') done(o.input != null ? null : false); if (e.key === 'Enter' && o.input != null) done(document.getElementById('dlgi').value); }
      bg.addEventListener('click', function (e) {
        var b = e.target.closest('[data-d]');
        if (e.target === bg) return done(o.input != null ? null : false);
        if (!b) return;
        if (b.dataset.d === '1') done(o.input != null ? document.getElementById('dlgi').value : true); else done(o.input != null ? null : false);
      });
      document.addEventListener('keydown', key);
      document.body.appendChild(bg);
      var f = bg.querySelector(o.input != null ? '#dlgi' : '[data-d="1"]'); if (f) f.focus();
    });
  }
  function markDirty(p) { if (DRAFT[p]) DRAFT[p].dirty = true; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  app.addEventListener('click', function (e) {
    var t = e.target.closest('button, a[data-go], a[data-act]');
    if (!t || t.disabled) return;
    var d = t.dataset, p = V.ptok;
    if (d.go) {
      e.preventDefault();
      if (d.go === 'm') go('m', d.p || p, d.t || 'tq');
      else if (d.go === 'help') { V = { name: 'help', ptok: p, tab: V.tab }; window.scrollTo(0, 0); render(); }
      else if (d.go === 'acct' && !S.tk) go('migrate');
      else { UI.pairing = UI.pairing && UI.pairing.err ? null : UI.pairing; go(d.go); }
      return;
    }
    if (d.tab) { V.tab = d.tab; window.scrollTo(0, 0); render(); if (d.tab === 'nk' && p) pollCmds(p, 0); return; }
    if (d.cmd) { send(p, d.cmd, +d.n || 0, d.s || ''); return; }
    if (d.today) {
      var m = M[p], st = m.st, base = UI.stepToday && UI.stepToday.p === p ? UI.stepToday.v : st.limit + st.bonus;
      UI.stepToday = { p: p, v: clamp(base + (+d.today), 15, 1440) };
      if (UI.stepToday.v === st.limit + st.bonus) { UI.stepToday = null; clearTimeout(todayT); render(); return; }
      clearTimeout(todayT); todayT = setTimeout(function () { sendToday(p); }, 3000); render(); return;
    }
    if (d.copy) { try { navigator.clipboard.writeText(d.copy); toast('Đã chép mã máy ' + d.copy); } catch (x) { toast(d.copy); } return; }
    if (d.period) { UI.period = d.period; if (d.period === 'custom' && !UI.from) { var ds = (M[p].use && M[p].use.days) || []; UI.from = ds.length > 7 ? ds[ds.length - 7][0] : (ds[0] || [''])[0]; UI.to = ds.length ? ds[ds.length - 1][0] : ''; } render(); return; }
    if (d.logf) { UI.logf = d.logf; render(); return; }
    if (d.appf) { UI.appf = d.appf; UI.appAll = false; render(); return; }
    if (d.filter) { var dw = draft(p, 'web'); dw.cfg.Filter = d.filter; markDirty(p); render(); return; }
    if (d.tagadd) {
      var inp = document.getElementById(d.src), dom = cleanDomain(inp && inp.value), dw2 = draft(p, 'web');
      if (!dom) { toast('Gõ tên trang web, ví dụ tiktok.com'); return; }
      var arr = dw2.cfg[d.tagadd] = dw2.cfg[d.tagadd] || [];
      if (arr.indexOf(dom) < 0) arr.push(dom);
      markDirty(p); render(); return;
    }
    if (d.tagdel) { var dw3 = draft(p, 'web'); dw3.cfg[d.tagdel].splice(+d.i, 1); markDirty(p); render(); return; }
    if (d.appdel != null) { var da = draft(p, 'apps'); da.cfg.Apps.splice(+d.appdel, 1); markDirty(p); render(); return; }
    if (d.appmode != null) { var da2 = draft(p, 'apps'), a = da2.cfg.Apps[+d.i]; a.Limit = d.appmode === '1' ? (a.Limit > 0 ? a.Limit : 60) : 0; markDirty(p); render(); return; }
    if (d.st) { stepKey(p, d.st, +d.d); return; }
    if (d.r) { ruleAct(p, d.r, +d.i, +d.d, +d.k); return; }
    switch (d.act) {
      case 'pair': doPair(); break;
      case 'reload': lastList = 0; refresh(true); toast('Đang tải lại…'); break;
      case 'install': if (installEvt) { installEvt.prompt(); installEvt = null; } break;
      case 'appall': UI.appAll = true; render(); break;
      case 'undo': delete DRAFT[p]; render(); break;
      case 'sendtoday': sendToday(p); break;
      case 'canceltoday': clearTimeout(todayT); UI.stepToday = null; render(); break;
      case 'save': saveSec(p, d.s); break;
      case 'rename':
        dlg({ title: 'Đổi tên máy', text: 'Tên này chỉ hiện trên điện thoại này, để dễ nhận máy của từng con. Để trống = dùng tên máy tính (' + ((M[p] && M[p].name) || (link(p) && link(p).name) || '') + ').',
              input: link(p).custom || '', ph: 'Ví dụ: Máy của Bin', ok: 'Lưu tên' }).then(function (nn) {
          if (nn == null || !link(p)) return; link(p).custom = nn.trim().slice(0, 40); save(); render();
          if (S.tk) api('tk_add', { links: [link(p)] });
        });
        break;
      case 'unpair':
        dlg({ title: 'Gỡ ghép máy này?', text: (S.tk ? 'Tài khoản này' : 'Điện thoại này') + ' sẽ không xem và điều khiển "' + mname(p) + '" được nữa. Máy vẫn khóa theo lịch như cũ. Muốn điều khiển lại phải tạo mã ghép mới trên máy tính.', ok: 'Gỡ ghép', danger: true }).then(function (yes) {
          if (!yes) return;
          api('ph_unpair', { ptok: p }).then(function () {
            if (S.tk) api('tk_drop', { ptok: p });
            S.links = S.links.filter(function (x) { return x.ptok !== p; }); save(); delete M[p];
            toast('Đã gỡ ghép.'); go(homeView());
          });
        });
        break;
    }
  });

  function stepKey(p, key, dir) {
    var m = /^(lim|app|wl|uw|rw|ua|ra)(\d+)(?:_(\d+))?$/.exec(key); if (!m) return;
    var i = +m[2];
    if (m[1] === 'app') { var da = draft(p, 'apps'), a = da.cfg.Apps[i]; a.Limit = clamp(a.Limit + dir * 5, 5, 600); markDirty(p); render(); return; }
    var c = draft(p, 'schedule').cfg, r = c.Rules[i], o = m[3] != null ? r.Wins[+m[3]] : r;
    if (!o) return;
    if (m[1] === 'lim') r.DayMax = clamp(r.DayMax + dir * 15, 0, 1440);
    if (m[1] === 'wl') o.Limit = clamp(o.Limit + dir * 15, 0, 1440);
    if (m[1] === 'uw' || m[1] === 'ua') o.BreakUse = clamp(o.BreakUse + dir * 15, 15, 240);
    if (m[1] === 'rw' || m[1] === 'ra') o.BreakRest = clamp(o.BreakRest + dir * 5, 15, 120);
    fixCompat(r); markDirty(p); render();
  }

  function ruleAct(p, what, i, day, k) {
    var c = draft(p, 'schedule').cfg;
    c.Rules = c.Rules || [];
    if (what === 'add') c.Rules.push({ Days: [false, false, false, false, false, false, false], Wins: [], DayMax: 120, Limit: 120, BreakOn: false, BreakUse: 60, BreakRest: 15 });
    else if (what === 'del') {
      dlg({ title: 'Xóa Lịch ' + (i + 1) + '?', text: 'Các ngày của lịch này sẽ thành ngày dùng tự do. Chưa gửi tới máy cho tới khi bấm Lưu lịch.', ok: 'Xóa lịch', danger: true }).then(function (yes) {
        if (!yes) return; var c2 = draft(p, 'schedule').cfg; c2.Rules.splice(i, 1); markDirty(p); render();
      });
      return;
    }
    else if (what === 'day') {
      var on = !c.Rules[i].Days[day];
      if (on) c.Rules.forEach(function (r, j) { if (j !== i) r.Days[day] = false; });
      c.Rules[i].Days[day] = on;
    }
    else if (what === 'addwin') {
      var rr = c.Rules[i], first = !rr.Wins.length;   // khoảng đầu tiên lấy nghỉ giải lao đang đặt cho cả ngày
      rr.Wins.push({ From: '08:00', To: '21:00', Limit: 0, BreakOn: first ? rr.BreakOn : false, BreakUse: first ? rr.BreakUse : 60, BreakRest: first ? rr.BreakRest : 15 });
      fixCompat(rr);
    }
    else if (what === 'delwin') { c.Rules[i].Wins.splice(k, 1); fixCompat(c.Rules[i]); }
    else if (what === 'sday') c.StudyDays[day] = !c.StudyDays[day];
    markDirty(p); render();
  }

  app.addEventListener('change', function (e) {
    var t = e.target, d = t.dataset, p = V.ptok;
    if (d.tp) {   // ô chọn giờ 24 giờ: ghép giờ + phút rồi xử lý như ô giờ cũ
      var wrap = t.parentNode, ss = wrap.querySelectorAll('select');
      t = { value: ('0' + ss[0].value).slice(-2) + ':' + ('0' + ss[1].value).slice(-2) }; d = wrap.dataset;
    }
    if (d.sw) {
      var id = d.sw, mm = /^b(a|w)(\d+)(?:_(\d+))?$/.exec(id);
      if (mm) { var rb = draft(p, 'schedule').cfg.Rules[+mm[2]], ob = mm[1] === 'w' ? rb.Wins[+mm[3]] : rb; if (ob) ob.BreakOn = t.checked; fixCompat(rb); }
      else if (id === 'bed') draft(p, 'schedule').cfg.BedOn = t.checked;
      else if (id === 'study') draft(p, 'schedule').cfg.StudyOn = t.checked;
      else if (id === 'LockTools') draft(p, 'apps').cfg.LockTools = t.checked;
      else draft(p, 'web').cfg[id] = t.checked;
      markDirty(p); render(); return;
    }
    if (d.w) { var r = draft(p, 'schedule').cfg.Rules[+d.i]; r.Wins[+d.k][d.w === 'from' ? 'From' : 'To'] = t.value; markDirty(p); return; }
    if (d.f) { draft(p, 'schedule').cfg[d.f] = t.value; markDirty(p); return; }
    if (d.u) { UI[d.u] = t.value; render(); return; }
    if (d.apptick) {
      var da = draft(p, 'apps'), apps = da.cfg.Apps = da.cfg.Apps || [];
      var idx = -1; apps.forEach(function (a, j) { if ((a.Exes || []).indexOf(d.apptick) >= 0) idx = j; });
      if (t.checked && idx < 0) apps.push({ Name: d.nm, Exes: [d.apptick], Limit: 0 });
      if (!t.checked && idx >= 0) apps.splice(idx, 1);
      markDirty(p); render();
    }
  });
  app.addEventListener('input', function (e) {
    if (e.target.id === 'appq') { UI.appq = e.target.value; UI.appAll = false; render(); }
    if (e.target.id === 'pcode' || e.target.id === 'pname') UI[e.target.id] = e.target.value;
    if (e.target.hasAttribute('data-f')) { UI.f[e.target.id] = e.target.value; if (e.target.hasAttribute('data-chk')) pwChecks(); }
  });

  function saveSec(p, sec) {
    var d = DRAFT[p];
    if (!d || d.sec !== sec) { toast('Chưa có thay đổi.'); return; }
    var c = d.cfg, part = {};
    if (sec === 'schedule') {
      var bad = null;
      (c.Rules || []).forEach(function (r, i) { r.Wins.forEach(function (w) { if (!w.From || !w.To || w.From === w.To) bad = 'Lịch ' + (i + 1) + ': khoảng giờ chưa đúng.'; }); });
      if (bad) { toast(bad); return; }
      (c.Rules || []).forEach(fixCompat);
      ['Rules', 'BedOn', 'BedFrom', 'BedTo', 'StudyOn', 'StudyFrom', 'StudyTo', 'StudyDays'].forEach(function (k) { part[k] = c[k]; });
    } else if (sec === 'web') ['Filter', 'BlockSocial', 'BlockGames', 'BlockVideo', 'BlockSites', 'AllowSites'].forEach(function (k) { part[k] = c[k]; });
    else ['Apps', 'LockTools'].forEach(function (k) { part[k] = c[k]; });
    send(p, 'setcfg', 0, sec, part).then(function (ok) {
      if (!ok) return;
      M[p].cfg = JSON.parse(JSON.stringify(c));   // hiện ngay bản vừa lưu; máy gửi bản thật sau khi nhận
      delete DRAFT[p]; render();
    });
  }

  // ------------------------------------------------------------ tài khoản phụ huynh (1.2.3)
  // Điện thoại giữ vé đăng nhập (S.tk). Khóa ký lệnh + mã liên kết từng máy nằm trên máy chủ (mã hóa),
  // nên đổi điện thoại / xóa dữ liệu chỉ cần đăng nhập lại. Điện thoại cũ chưa có tài khoản vẫn dùng như trước.
  var link_code = {};
  function homeView() { return S.tk || S.links.length ? 'list' : 'login'; }
  function startView() {
    if (S.tk) return S.acct && S.acct.doi ? 'chpw' : 'list';
    if (S.links.length) return Date.now() - (S.laterAt || 0) > 86400000 ? 'migrate' : 'list';
    return 'login';
  }
  function initial(s) { s = String(s || '').trim().split(/\s+/).pop() || '?'; return s.charAt(0).toUpperCase(); }
  function sdtFmt(s) { s = String(s || ''); return s.length === 10 ? s.slice(0, 4) + ' ' + s.slice(4, 7) + ' ' + s.slice(7) : s.length === 11 ? s.slice(0, 4) + ' ' + s.slice(4, 7) + ' ' + s.slice(7) : s; }
  function sdtOk(s) { s = String(s || '').replace(/[^0-9+]/g, ''); if (s.indexOf('+84') === 0) s = '0' + s.slice(3); return /^0\d{9,10}$/.test(s) ? s : ''; }
  function pwHash(pw) { return E.sha256hex('NTKido-pw|' + pw); }
  function guessName() {
    var u = navigator.userAgent || '';
    if (/iPhone/.test(u)) return 'iPhone';
    if (/iPad/.test(u)) return 'iPad';
    var m = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build|\))/.exec(u);
    if (m && m[1].trim().length > 2 && !/^(wv|K|Mobile)$/.test(m[1].trim())) return m[1].trim().slice(0, 30);
    return /Android/.test(u) ? 'Điện thoại Android' : 'Điện thoại';
  }
  function fv(id) { var el = document.getElementById(id); return el ? el.value : (UI.f[id] || ''); }

  // nhận dữ liệu tài khoản từ máy chủ (đăng nhập, tạo tài khoản, mở app)
  function applyAcct(r, keepLocal) {
    var v = r.vault || { links: [] }, local = S.links.slice(), mySeed = S.seed, myPub = S.pub;
    if (r.tk) S.tk = r.tk;
    S.acct = r.acct;
    if (v.seed && v.pub) { S.seed = v.seed; S.pub = v.pub; }
    var have = {};
    S.links = (v.links || []).map(function (x) { have[x.ptok] = 1; return { ptok: x.ptok, seed: x.seed, pub: x.pub, name: x.name || 'Máy tính', custom: x.custom || '' }; });
    // máy đang theo dõi trên điện thoại này nhưng chưa có trong tài khoản: đưa vào tài khoản
    var extra = keepLocal ? local.filter(function (l) { return !have[l.ptok]; }).map(function (l) {
      return { ptok: l.ptok, seed: l.seed || mySeed, pub: l.pub || myPub, name: l.name, custom: l.custom || '' };
    }).filter(function (l) { return l.seed && l.pub; }) : [];
    S.links = S.links.concat(extra);
    save();
    if (extra.length) api('tk_add', { links: extra, seed: S.seed || mySeed, pub: S.pub || myPub }).then(function (x) { if (x.ok && x.added < extra.length) tkMe(); });
  }
  function tkMe() {
    if (!S.tk) return;
    api('tk_me', {}).then(function (r) {
      if (!r.ok) return;
      var before = S.links.map(function (l) { return l.ptok + (l.custom || ''); }).join();
      applyAcct(r, true);
      if (r.acct.doi && !AUTHV[V.name]) { go('chpw'); return; }
      if (S.links.map(function (l) { return l.ptok + (l.custom || ''); }).join() !== before) { lastList = 0; refresh(true); render(); }
    });
  }
  function signedOut(msg) {
    var keep = { seed: '', pub: '', pname: S.pname, links: [], seq: S.seq || 0, skew: S.skew || 0, outMsg: msg || '' };
    S = keep; save();
    M = {}; CMDS = {}; DRAFT = {}; UI.phones = null; UI.locked = false; UI.f = {};
    UI.authMsg = msg ? { err: true, msg: msg } : null;
    V = { name: 'login', ptok: '', tab: 'tq' }; window.scrollTo(0, 0); render();
  }

  // ------------------------------------------------------------ màn đăng nhập / tạo tài khoản
  function field(id, label, type, ph, hint, extra) {
    return '<label class="f" for="' + id + '">' + label + '<input id="' + id + '" data-f type="' + type + '"' + (extra || '') + ' placeholder="' + h(ph || '') + '" value="' + h(UI.f[id] || '') + '">' +
      (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
  }
  function telf(id, label, hint) { return field(id, label, 'tel', '0912 345 678', hint, ' inputmode="tel" autocomplete="tel" maxlength="16"'); }
  function pwf(id, label, hint, ac, chk) {
    var show = UI.eye[id];
    return '<label class="f" for="' + id + '">' + label + '<span class="pw"><input id="' + id + '" data-f' + (chk ? ' data-chk' : '') + ' type="' + (show ? 'text' : 'password') + '" autocomplete="' + (ac || 'current-password') + '" maxlength="64" value="' + h(UI.f[id] || '') + '">' +
      '<button type="button" class="eye" data-ac="eye" data-id="' + id + '" aria-label="' + (show ? 'Ẩn' : 'Hiện') + ' mật khẩu">' + (show ? 'Ẩn' : 'Hiện') + '</button></span>' +
      (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
  }
  function msgBox(m) { return m && m.msg ? '<div class="note ' + (m.err ? 'red' : m.ok ? 'green' : 'blue row') + '">' + (m.err || m.ok ? '' : '<span class="spin"></span>') + '<span>' + h(m.msg) + '</span></div>' : ''; }
  function busyBtn(act, label, m) { return '<button class="btn pri" data-ac="' + act + '"' + (m && !m.err && !m.ok ? ' disabled' : '') + '>' + label + '</button>'; }
  function authTop(title, back) {
    return '<div class="top">' + (back ? '<button class="back" data-ac="nav" data-v="' + back + '" aria-label="Quay lại">' + ico(I.back, 24) + '</button>' : '') + '<div class="grow"><h1>' + h(title) + '</h1></div></div>';
  }
  function pendingCode() { return UI.pcode && UI.pcode.length === 6 ? '<div class="note blue">Sau khi đăng nhập, app tự thêm máy tính có mã ghép <b>' + h(UI.pcode) + '</b>.</div>' : ''; }

  function vLogin() {
    var n = S.links.length;
    return '<div class="brand"><div class="logo" aria-hidden="true">NT<br>Kido</div><h1>NT Kido</h1><div class="muted">Theo dõi và quản lý máy tính của con</div></div>' +
      '<div class="wrap"><div class="card"><h2>Đăng nhập</h2>' + msgBox(UI.authMsg || (S.outMsg ? { err: true, msg: S.outMsg } : null)) + pendingCode() +
      (n ? '<div class="note blue">' + n + ' máy tính đang theo dõi trên điện thoại này sẽ tự vào tài khoản. Không cần ghép lại.</div>' : '') +
      telf('lsdt', 'Số điện thoại') + pwf('lpw', 'Mật khẩu') +
      '<div style="text-align:right;margin-top:-4px"><button class="btn link" data-ac="nav" data-v="forgot">Quên mật khẩu?</button></div>' +
      busyBtn('login', 'Đăng nhập', UI.authMsg) +
      '<div class="or"><span>hoặc</span></div>' +
      '<button class="btn" disabled aria-disabled="true"><span class="g">G</span> Đăng nhập bằng Google <span class="soon">Sắp có</span></button>' +
      '<div class="muted">Được người bán tạo tài khoản sẵn? Đăng nhập bằng số điện thoại và mật khẩu được cấp ở trên.</div></div>' +
      '<div class="center">Chưa có tài khoản? <button class="btn link" data-ac="nav" data-v="signup">Tạo tài khoản</button></div>' +
      (n ? '<div class="center"><button class="btn link" data-ac="later">Để sau, vào xem máy</button></div>' : '') + installHint() + '</div>';
  }
  function vSignup() {
    return authTop('Tạo tài khoản', 'login') + '<div class="wrap"><div class="card">' +
      '<div class="muted">Tạo tài khoản một lần, sau này đổi điện thoại chỉ cần đăng nhập lại là thấy đủ các máy tính của con.</div>' +
      msgBox(UI.authMsg) + pendingCode() +
      field('sten', 'Tên gọi', 'text', 'Ví dụ: Mẹ Lan', '', ' maxlength="40" autocomplete="name"') +
      telf('ssdt', 'Số điện thoại', 'Dùng để đăng nhập. Không gửi tin nhắn xác nhận.') +
      pwf('spw', 'Mật khẩu', 'Ít nhất 6 ký tự.', 'new-password') + pwf('spw2', 'Nhập lại mật khẩu', '', 'new-password') +
      '<div class="note blue">Bố và mẹ có thể cùng đăng nhập một tài khoản trên hai điện thoại.</div>' +
      busyBtn('signup', 'Tạo tài khoản', UI.authMsg) + '</div>' +
      '<div class="center">Đã có tài khoản? <button class="btn link" data-ac="nav" data-v="login">Đăng nhập</button></div></div>';
  }
  function vMigrate() {
    var n = S.links.length;
    return '<div class="top"><div class="grow"><h1>NT Kido đã có tài khoản</h1><div class="sub">Tạo tài khoản để giữ các máy tính này khi đổi điện thoại hoặc xóa dữ liệu trình duyệt.</div></div></div>' +
      '<div class="wrap"><div class="card"><h2>Điện thoại này đang theo dõi ' + n + ' máy tính</h2>' +
      S.links.map(function (l) { return '<div class="between li"><b>' + h(mname(l.ptok)) + '</b><span class="pill p-teal">Sẽ chuyển</span></div>'; }).join('') +
      '<div class="note green">Khi tạo tài khoản hoặc đăng nhập, ' + n + ' máy này tự vào tài khoản. Không cần ghép lại.</div></div>' +
      '<div class="card">' + msgBox(UI.authMsg) +
      field('sten', 'Tên gọi', 'text', 'Ví dụ: Mẹ Lan', '', ' maxlength="40" autocomplete="name"') +
      telf('ssdt', 'Số điện thoại', 'Dùng để đăng nhập. Không gửi tin nhắn xác nhận.') +
      pwf('spw', 'Mật khẩu', 'Ít nhất 6 ký tự.', 'new-password') +
      busyBtn('signup', 'Tạo tài khoản và giữ ' + n + ' máy', UI.authMsg) + '</div>' +
      '<div class="center">Đã có tài khoản? <button class="btn link" data-ac="nav" data-v="login">Đăng nhập để thêm ' + n + ' máy</button></div>' +
      '<div class="center"><button class="btn link muted" data-ac="later">Để sau</button></div></div>';
  }
  function chkRow(ok, label) { return '<li class="' + (ok ? 'ok' : '') + '">' + (ok ? '✓' : '○') + ' ' + label + '</li>'; }
  function pwChecks() {
    var el = document.getElementById('chk'); if (!el) return;
    var a = fv('npw'), b = fv('npw2'), hasOld = V.name === 'chpw', old = UI.tmpPw != null && !UI.chVol ? UI.tmpPw : fv('opw');
    el.innerHTML = chkRow(a.length >= 6, 'Ít nhất 6 ký tự') + (hasOld ? chkRow(a.length > 0 && a !== old, UI.chVol ? 'Khác mật khẩu hiện tại' : 'Khác mật khẩu tạm') : '') + chkRow(a.length > 0 && a === b, 'Hai ô giống nhau');
  }
  function vChpw() {
    var a = S.acct || {}, vol = UI.chVol;
    var out = authTop(vol ? 'Đổi mật khẩu' : 'Đặt mật khẩu mới', vol ? 'acct' : '') + '<div class="wrap"><div class="card">' +
      '<div class="row"><span class="av" style="background:' + avColor(a.sdt || 'x') + '">' + h(initial(a.ten)) + '</span><div><b>Chào ' + h(a.ten || '') + '</b><div class="muted">' + h(sdtFmt(a.sdt)) + '</div></div></div>' +
      (vol ? '' : '<div class="note">Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu riêng để tiếp tục, sau đó chỉ bạn biết mật khẩu này.</div>') +
      msgBox(UI.authMsg) +
      (vol || UI.tmpPw == null ? pwf('opw', vol ? 'Mật khẩu hiện tại' : 'Mật khẩu tạm', '', 'current-password', true) : '') +
      pwf('npw', 'Mật khẩu mới', '', 'new-password', true) + pwf('npw2', 'Nhập lại mật khẩu mới', '', 'new-password', true) +
      '<ul class="chk" id="chk"></ul>' +
      (vol ? '<label class="row"><input type="checkbox" id="pwout" checked style="width:22px;height:22px;accent-color:var(--teal)"> Đăng xuất các điện thoại khác</label>' : '') +
      busyBtn('chpw', vol ? 'Đổi mật khẩu' : 'Lưu và tiếp tục', UI.authMsg) + '</div>' +
      (vol ? '' : '<div class="center"><button class="btn link" data-ac="logout1">Đăng xuất</button></div>') + '</div>';
    setTimeout(pwChecks, 0);
    return out;
  }
  function vForgot() {
    var sent = UI.fgSent;
    return authTop('Quên mật khẩu', 'login') + '<div class="wrap"><div class="muted">Chọn một trong hai cách để lấy lại mật khẩu.</div>' +
      '<div class="card"><div class="row"><span class="step-n">1</span><h2>Gửi yêu cầu đặt lại</h2></div>' +
      '<div class="muted">Người bán sẽ đặt lại và gửi mật khẩu tạm tới số điện thoại bạn đã đăng ký.</div>' +
      (sent ? '<div class="note green">Đã gửi yêu cầu lúc ' + hm(sent.at) + '. Bạn sẽ nhận mật khẩu tạm qua tin nhắn hoặc Zalo của số ' + h(sdtFmt(sent.sdt)) + '. Đăng nhập bằng mật khẩu tạm rồi đặt mật khẩu mới.</div>' :
        msgBox(UI.authMsg) + telf('fsdt', 'Số điện thoại đã đăng ký') +
        '<label class="f" for="fmsg">Lời nhắn (không bắt buộc)<textarea id="fmsg" data-f rows="2" maxlength="300" placeholder="Vừa đổi điện thoại mới, quên mật khẩu.">' + h(UI.f.fmsg || '') + '</textarea></label>' +
        busyBtn('forgot', 'Gửi yêu cầu', UI.authMsg)) + '</div>' +
      '<div class="card"><div class="row"><span class="step-n">2</span><h2>Tự đặt lại ngay bằng máy tính của con</h2></div>' +
      '<div class="muted">Cần mật khẩu phụ huynh của NT Kido trên máy tính đó.</div>' +
      '<button class="btn" data-ac="nav" data-v="forgot2">Đặt lại bằng máy tính</button></div></div>';
  }
  function vForgot2() {
    setTimeout(pwChecks, 0);
    var st = [['Trên máy tính của con, mở NT Kido và nhập mật khẩu phụ huynh.'], ['Vào tab <b>Cài đặt</b> › thẻ <b>Kết nối app điện thoại</b>, bấm <b>Đặt lại mật khẩu app</b>.'], ['Nhập mã 6 số hiện trên máy tính và mật khẩu mới dưới đây.']];
    return authTop('Đặt lại bằng máy tính của con', 'forgot') + '<div class="wrap"><div class="card">' +
      st.map(function (x, i) { return '<div class="row" style="align-items:flex-start"><span class="step-n">' + (i + 1) + '</span><span>' + x[0] + '</span></div>'; }).join('') + '</div>' +
      '<div class="card">' + msgBox(UI.authMsg) + telf('rsdt', 'Số điện thoại đã đăng ký') +
      field('rcode', 'Mã trên máy tính', 'text', '482917', 'Mã dùng được một lần, trong 10 phút.', ' class="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"') +
      pwf('npw', 'Mật khẩu mới', '', 'new-password', true) + pwf('npw2', 'Nhập lại mật khẩu mới', '', 'new-password', true) + '<ul class="chk" id="chk"></ul>' +
      busyBtn('reset', 'Đặt lại mật khẩu', UI.authMsg) + '</div>' +
      '<div class="center">Không có máy tính bên cạnh? <button class="btn link" data-ac="nav" data-v="forgot">Gửi yêu cầu đặt lại</button></div></div>';
  }

  // ------------------------------------------------------------ tài khoản
  function loadPhones() {
    if (!S.tk) return;
    api('tk_phones', {}).then(function (r) { if (r.ok) { UI.phones = r.list; if (V.name === 'acct') render(); } });
  }
  function vAcct() {
    var a = S.acct || {};
    var out = '<div class="top"><div class="grow"><h1>Tài khoản</h1></div></div><div class="wrap">' +
      '<div class="card"><div class="row"><span class="av lg" style="background:' + avColor(a.sdt || 'x') + '">' + h(initial(a.ten)) + '</span><div class="grow"><div class="nm">' + h(a.ten || '') + '</div><div class="muted">' + h(sdtFmt(a.sdt)) + ' · ' + S.links.length + ' máy tính</div></div></div>' +
      '<button class="rowbtn" data-ac="rename">Đổi tên gọi<span>›</span></button>' +
      '<button class="rowbtn" data-ac="nav" data-v="chpw" data-vol="1">Đổi mật khẩu<span>›</span></button>' +
      '<div class="rowbtn off">Liên kết Google<span class="muted">Sắp có</span></div></div>' +
      '<div class="card"><h2>Các điện thoại đang đăng nhập</h2>';
    if (!UI.phones) out += '<div class="row"><span class="spin"></span><span class="muted">Đang tải…</span></div>';
    else {
      out += UI.phones.map(function (p) {
        var when = p.me ? 'Điện thoại này · đang dùng' : 'Lần cuối ' + (dmy(p.seen || p.at) === dmy(Date.now()) ? 'hôm nay ' : dmy(p.seen || p.at) + ' ') + hm(p.seen || p.at);
        return '<div class="between li"><div class="grow"><b>' + h(p.name) + '</b><div class="muted">' + h(when) + '</div></div>' + (p.me ? '' : '<button class="btn sm" data-ac="out1" data-id="' + h(p.id) + '" data-n="' + h(p.name) + '">Đăng xuất</button>') + '</div>';
      }).join('');
      if (UI.phones.length > 1) out += '<button class="btn warn" data-ac="outall">Đăng xuất tất cả điện thoại khác</button>';
    }
    out += '</div><div class="card"><div class="between"><div class="grow"><b>Khóa app bằng mã PIN</b><div class="muted">Hỏi mã PIN 4 số mỗi lần mở app trên điện thoại này.</div></div>' + '<label class="sw"><input type="checkbox" id="pinsw"' + (S.pinH ? ' checked' : '') + '><span></span><b class="sr">Khóa app bằng mã PIN</b></label>' + '</div></div>' +
      '<button class="btn" data-ac="logout1">Đăng xuất</button><div class="muted center">Đăng xuất không xóa máy tính nào. Đăng nhập lại là thấy đủ.</div>' +
      installHint() + '</div>';
    return out;
  }

  // ------------------------------------------------------------ mã PIN
  function pinHash(pin) { return E.sha256hex('NTKido-pin|' + pin + '|' + ((S.acct && S.acct.id) || '')); }
  function vPin() {
    var dots = ''; for (var i = 0; i < 4; i++) dots += '<i class="' + (i < UI.pin.length ? 'on' : '') + '"></i>';
    var keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(function (k) {
      return k === '' ? '<span></span>' : '<button data-ac="pin" data-k="' + k + '" aria-label="' + (k === '⌫' ? 'Xóa' : k) + '">' + k + '</button>';
    }).join('');
    return '<div class="pinv"><div class="logo sm" aria-hidden="true">NT<br>Kido</div><h1>Nhập mã PIN</h1><div class="muted">' + h((S.acct && S.acct.ten) || '') + '</div>' +
      '<div class="dots" aria-label="Đã nhập ' + UI.pin.length + ' số">' + dots + '</div>' +
      (UI.pinErr ? '<div class="note red" role="alert">' + h(UI.pinErr) + '</div>' : '') +
      '<div class="keys">' + keys + '</div>' +
      '<button class="btn link" data-ac="pinforgot">Quên mã PIN?</button></div>';
  }
  function pinKey(k) {
    if (k === '⌫') { UI.pin = UI.pin.slice(0, -1); render(); return; }
    if (UI.pin.length >= 4) return;
    UI.pin += k; UI.pinErr = '';
    render();
    if (UI.pin.length < 4) return;
    pinHash(UI.pin).then(function (x) {
      if (x === S.pinH) { UI.locked = false; UI.pin = ''; UI.pinBad = 0; render(); refresh(true); tkMe(); return; }
      UI.pinBad = (UI.pinBad || 0) + 1; UI.pin = '';
      UI.pinErr = UI.pinBad >= 5 ? 'Sai mã PIN 5 lần. Bấm Quên mã PIN để đăng xuất rồi đăng nhập lại.' : 'Sai mã PIN, thử lại.';
      render();
    });
  }
  function setPin() {
    dlg({ title: 'Đặt mã PIN 4 số', text: 'Mã này chỉ dùng trên điện thoại này, để người khác cầm máy không mở được app.', input: '', type: 'password', num: true, max: 4, ph: '4 số', ok: 'Tiếp' }).then(function (a) {
      if (a == null) { render(); return; }
      if (!/^\d{4}$/.test(a)) { toast('Mã PIN gồm đúng 4 số.'); render(); return; }
      dlg({ title: 'Nhập lại mã PIN', input: '', type: 'password', num: true, max: 4, ph: '4 số', ok: 'Lưu mã PIN' }).then(function (b) {
        if (b == null) { render(); return; }
        if (a !== b) { toast('Hai lần nhập không giống nhau.'); render(); return; }
        pinHash(a).then(function (x) { S.pinH = x; save(); toast('Đã bật khóa bằng mã PIN.'); render(); });
      });
    });
  }

  // ------------------------------------------------------------ thêm máy (quét QR hoặc nhập mã)
  function addCard() {
    return '<div class="card"><h2>Thêm máy tính</h2><div class="muted">Trên máy tính của con: NT Kido, tab <b>Cài đặt</b>, thẻ <b>Kết nối app điện thoại</b>, bấm <b>Tạo mã ghép</b>.</div>' +
      '<button class="btn pri" data-ac="scan">' + ico(I.qr) + ' Quét mã QR trên máy tính</button>' +
      '<div class="muted center">Hoặc nhập mã ghép 6 ký tự</div>' +
      '<div class="row"><input id="acode" data-f type="text" class="code sm" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7Q 4M2" value="' + h(UI.f.acode || '') + '" aria-label="Mã ghép 6 ký tự">' +
      '<button class="btn" data-ac="addcode" style="flex:none">Thêm</button></div></div>';
  }
  function startPair(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) { toast('Mã ghép có 6 ký tự (chữ và số), xem trên máy tính.'); return; }
    UI.pcode = code; UI.f.acode = '';
    if (UI.pname == null) UI.pname = S.pname || guessName();
    UI.pairing = null;
    go('pair');
    setTimeout(doPair, 0);
  }
  function codeFromText(t) {
    t = String(t || '');
    var m = /[#&?]g=([A-Za-z0-9]{6})/.exec(t);
    if (m) return m[1].toUpperCase();
    t = t.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return t.length === 6 ? t : '';
  }
  var scanStream = null, scanTimer = null;
  function stopScan() {
    clearInterval(scanTimer); scanTimer = null;
    if (scanStream) scanStream.getTracks().forEach(function (x) { x.stop(); });
    scanStream = null;
    var o = document.getElementById('scanv'); if (o) o.remove();
  }
  function loadJsQR() {
    return new Promise(function (res, rej) {
      if (window.jsQR) return res();
      var sc = document.createElement('script'); sc.src = 'jsqr.js';
      sc.onload = function () { if (window.jsQR) res(); else rej({ jsqr: 1 }); };
      sc.onerror = function () { rej({ jsqr: 1 }); };
      document.head.appendChild(sc);
    });
  }
  function startScan() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      dlg({ title: 'Quét mã QR', text: 'Mở ứng dụng Camera của điện thoại, hướng vào mã QR trên máy tính rồi bấm vào đường link hiện ra. App sẽ mở và tự điền mã. Hoặc nhập mã ghép 6 ký tự ở ô bên dưới nút quét.', one: true });
      return;
    }
    var det = null;
    if ('BarcodeDetector' in window) { try { det = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; } }
    var ov = document.createElement('div'); ov.id = 'scanv'; ov.className = 'scan';
    ov.innerHTML = '<video playsinline muted autoplay></video><div class="scan-box"></div><div class="scan-t">Hướng camera vào mã QR trên máy tính</div><button class="btn" id="scanx">Đóng</button>';
    document.body.appendChild(ov);
    ov.querySelector('#scanx').onclick = stopScan;
    var cv = document.createElement('canvas'), cx = null;
    function found(txt) { var c = codeFromText(txt || ''); if (c) { stopScan(); startPair(c); } }
    (det ? Promise.resolve() : loadJsQR()).then(function () {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    }).then(function (st) {
      if (!document.getElementById('scanv')) { st.getTracks().forEach(function (x) { x.stop(); }); return; }
      scanStream = st;
      var v = ov.querySelector('video'); v.srcObject = st;
      scanTimer = setInterval(function () {
        if (v.readyState < 2 || !v.videoWidth) return;
        if (det) {
          det.detect(v).then(function (list) { if (list && list.length) found(list[0].rawValue); }).catch(function () { });
          return;
        }
        var k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
        cx = cx || cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(v, 0, 0, cv.width, cv.height);
        var q = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
        if (q) found(q.data);
      }, 300);
    }).catch(function (err) {
      stopScan();
      if (err && err.jsqr) dlg({ title: 'Chưa quét được', text: 'Chưa tải được bộ quét mã (mạng yếu). Dùng Camera của điện thoại để quét, hoặc nhập mã ghép 6 ký tự.', one: true });
      else dlg({ title: 'Chưa mở được camera', text: 'Cho phép app dùng camera (trong cài đặt của điện thoại), hoặc nhập mã ghép 6 ký tự.', one: true });
    });
  }

  // ------------------------------------------------------------ thao tác tài khoản
  function aBusy(m) { UI.authMsg = { msg: m }; render(); }
  function aFail(r) { UI.authMsg = { err: true, msg: r.err || 'Chưa làm được, thử lại.' }; render(); }
  function afterLogin(r, tmp) {
    UI.authMsg = null; UI.f = {}; UI.eye = {}; delete S.outMsg;
    applyAcct(r, true);
    if (r.acct.doi) { UI.tmpPw = tmp; UI.chVol = false; V = { name: 'chpw', ptok: '', tab: 'tq' }; render(); return; }
    UI.tmpPw = null;
    toast('Chào ' + r.acct.ten + '. ' + (S.links.length ? 'Đã có ' + S.links.length + ' máy tính trong tài khoản.' : 'Thêm máy tính của con để bắt đầu.'));
    if (UI.pcode && UI.pcode.length === 6) { startPair(UI.pcode); return; }
    go('list');
  }
  function doLogin() {
    var sdt = sdtOk(fv('lsdt')), pw = fv('lpw');
    if (!sdt) return aFail({ err: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).' });
    if (!pw) return aFail({ err: 'Nhập mật khẩu.' });
    aBusy('Đang đăng nhập…');
    pwHash(pw).then(function (x) { return api('tk_login', { sdt: sdt, pwh: x, pname: S.pname || guessName() }); }).then(function (r) {
      if (!r.ok) return aFail(r);
      afterLogin(r, pw);
    });
  }
  function doSignup() {
    var mig = V.name === 'migrate';
    var ten = fv('sten').replace(/[\u0000-\u001f]/g, ' ').trim(), sdt = sdtOk(fv('ssdt')), pw = fv('spw'), pw2 = mig ? pw : fv('spw2');
    if (!ten) return aFail({ err: 'Nhập tên gọi (ví dụ: Mẹ Lan).' });
    if (!sdt) return aFail({ err: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).' });
    if (pw.length < 6) return aFail({ err: 'Mật khẩu cần ít nhất 6 ký tự.' });
    if (pw !== pw2) return aFail({ err: 'Hai ô mật khẩu chưa giống nhau.' });
    aBusy(S.links.length ? 'Đang tạo tài khoản và chuyển ' + S.links.length + ' máy…' : 'Đang tạo tài khoản…');
    ensureKey().then(function () { return pwHash(pw); }).then(function (x) {
      var links = S.links.map(function (l) { return { ptok: l.ptok, seed: l.seed || S.seed, pub: l.pub || S.pub, name: l.name, custom: l.custom || '' }; });
      return api('tk_signup', { ten: ten, sdt: sdt, pwh: x, pname: S.pname || guessName(), seed: S.seed, pub: S.pub, links: links });
    }).then(function (r) {
      if (!r.ok) return aFail(r);
      var n = S.links.length;
      afterLogin(r, null);
      if (n) toast('Đã tạo tài khoản. ' + r.vault.links.length + ' máy đã vào tài khoản, không cần ghép lại.');
    });
  }
  function doChpw() {
    var vol = UI.chVol, old = UI.tmpPw != null && !vol ? UI.tmpPw : fv('opw'), a = fv('npw'), b = fv('npw2');
    if (!old) return aFail({ err: vol ? 'Nhập mật khẩu hiện tại.' : 'Nhập mật khẩu tạm.' });
    if (a.length < 6) return aFail({ err: 'Mật khẩu mới cần ít nhất 6 ký tự.' });
    if (a === old) return aFail({ err: vol ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : 'Mật khẩu mới phải khác mật khẩu tạm.' });
    if (a !== b) return aFail({ err: 'Hai ô mật khẩu mới chưa giống nhau.' });
    var others = vol ? !!(document.getElementById('pwout') || {}).checked : true;
    aBusy('Đang lưu mật khẩu…');
    Promise.all([pwHash(old), pwHash(a)]).then(function (x) { return api('tk_pw', { old: x[0], pwh: x[1], others: others }); }).then(function (r) {
      if (!r.ok) return aFail(r);
      S.acct = r.acct; save(); UI.tmpPw = null; UI.authMsg = null; UI.f = {}; UI.eye = {};
      toast('Đã đổi mật khẩu.' + (others ? ' Các điện thoại khác cần đăng nhập lại.' : ''));
      if (vol) { UI.phones = null; go('acct'); }
      else if (UI.pcode && UI.pcode.length === 6) startPair(UI.pcode);
      else go('list');
    });
  }
  function doForgot() {
    var sdt = sdtOk(fv('fsdt'));
    if (!sdt) return aFail({ err: 'Nhập đúng số điện thoại đã đăng ký (10 số).' });
    aBusy('Đang gửi yêu cầu…');
    api('tk_forgot', { sdt: sdt, msg: fv('fmsg') }).then(function (r) {
      if (!r.ok) return aFail(r);
      UI.authMsg = null; UI.fgSent = { at: Date.now(), sdt: sdt }; render();
    });
  }
  function doReset() {
    var sdt = sdtOk(fv('rsdt')), code = fv('rcode').replace(/\D/g, ''), a = fv('npw'), b = fv('npw2');
    if (!sdt) return aFail({ err: 'Nhập đúng số điện thoại đã đăng ký.' });
    if (code.length !== 6) return aFail({ err: 'Mã đặt lại có 6 số, xem trên máy tính của con.' });
    if (a.length < 6) return aFail({ err: 'Mật khẩu mới cần ít nhất 6 ký tự.' });
    if (a !== b) return aFail({ err: 'Hai ô mật khẩu mới chưa giống nhau.' });
    aBusy('Đang đặt lại mật khẩu…');
    pwHash(a).then(function (x) { return api('tk_reset_code', { sdt: sdt, code: code, pwh: x, pname: S.pname || guessName() }); }).then(function (r) {
      if (!r.ok) return aFail(r);
      toast('Đã đặt lại mật khẩu. Các điện thoại khác cần đăng nhập lại.');
      afterLogin(r, null);
    });
  }
  function logoutMe() {
    dlg({ title: 'Đăng xuất?', text: 'Đăng xuất không xóa máy tính nào. Đăng nhập lại bằng số điện thoại và mật khẩu là thấy đủ.', ok: 'Đăng xuất', danger: true }).then(function (yes) {
      if (!yes) return;
      api('tk_logout', {}).then(function () { signedOut(null); toast('Đã đăng xuất.'); });
    });
  }

  var AUTHV = { login: vLogin, signup: vSignup, migrate: vMigrate, chpw: vChpw, forgot: vForgot, forgot2: vForgot2 };
  var VIEWX = { acct: vAcct };

  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-ac]');
    if (!t || t.disabled) return;
    var d = t.dataset;
    switch (d.ac) {
      case 'nav':
        UI.authMsg = null;
        if (d.v === 'chpw') { UI.chVol = !!d.vol; UI.tmpPw = null; }
        V = { name: d.v, ptok: '', tab: 'tq' }; window.scrollTo(0, 0); render(); break;
      case 'eye': UI.f[d.id] = fv(d.id); UI.eye[d.id] = !UI.eye[d.id]; render(); break;
      case 'login': doLogin(); break;
      case 'signup': doSignup(); break;
      case 'chpw': doChpw(); break;
      case 'forgot': doForgot(); break;
      case 'reset': doReset(); break;
      case 'later': S.laterAt = Date.now(); save(); UI.authMsg = null; go('list'); break;
      case 'logout1': logoutMe(); break;
      case 'rename':
        dlg({ title: 'Đổi tên gọi', text: 'Tên hiện trong app và trên máy tính của con (ví dụ: Mẹ Lan).', input: (S.acct && S.acct.ten) || '', ok: 'Lưu tên' }).then(function (nn) {
          if (nn == null || !nn.trim()) return;
          api('tk_rename', { ten: nn.trim() }).then(function (r) { if (!r.ok) { toast(r.err); return; } S.acct = r.acct; save(); render(); toast('Đã đổi tên gọi.'); });
        });
        break;
      case 'out1':
        dlg({ title: 'Đăng xuất "' + d.n + '"?', text: 'Điện thoại đó sẽ phải đăng nhập lại mới xem và điều khiển được máy tính của con.', ok: 'Đăng xuất', danger: true }).then(function (yes) {
          if (!yes) return;
          api('tk_logout', { id: d.id }).then(function (r) { toast(r.ok ? 'Đã đăng xuất "' + d.n + '".' : (r.err || 'Chưa làm được')); loadPhones(); });
        });
        break;
      case 'outall':
        dlg({ title: 'Đăng xuất tất cả điện thoại khác?', text: 'Chỉ điện thoại này còn đăng nhập. Điện thoại khác muốn dùng phải đăng nhập lại.', ok: 'Đăng xuất hết', danger: true }).then(function (yes) {
          if (!yes) return;
          api('tk_logout', { others: true }).then(function (r) { toast(r.ok ? 'Đã đăng xuất các điện thoại khác.' : (r.err || 'Chưa làm được')); loadPhones(); });
        });
        break;
      case 'pin': pinKey(d.k === '⌫' ? '⌫' : String(d.k)); break;
      case 'pinforgot':
        dlg({ title: 'Quên mã PIN?', text: 'Đăng xuất rồi đăng nhập lại bằng số điện thoại và mật khẩu. Mã PIN sẽ được bỏ; vào Tài khoản để đặt mã mới.', ok: 'Đăng xuất', danger: true }).then(function (yes) {
          if (!yes) return;
          api('tk_logout', {}).then(function () { signedOut(null); });
        });
        break;
      case 'scan': startScan(); break;
      case 'addcode': startPair(fv('acode')); break;
    }
  });
  app.addEventListener('change', function (e) {
    if (e.target.id !== 'pinsw') return;
    if (e.target.checked) setPin();
    else dlg({ title: 'Tắt khóa mã PIN?', text: 'Mở app sẽ không hỏi mã PIN nữa trên điện thoại này.', ok: 'Tắt' }).then(function (yes) { if (yes) { S.pinH = ''; save(); toast('Đã tắt khóa mã PIN.'); } render(); });
  });
  app.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !AUTHV[V.name] || e.target.tagName === 'TEXTAREA') return;
    var b = app.querySelector('.btn.pri[data-ac]'); if (b && !b.disabled) { e.preventDefault(); b.click(); }
  });

  // ------------------------------------------------------------ chạy
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
  if (!window.crypto || !crypto.subtle || typeof BigInt === 'undefined') {
    app.innerHTML = '<div class="wrap" style="padding-top:30px"><div class="note red">Trình duyệt này quá cũ. Cập nhật Chrome (Android) hoặc iOS (iPhone) rồi mở lại trang.</div></div>';
    return;
  }
  // mở từ mã QR trên máy tính: ...#g=MÃGHÉP
  function fromLink(first) {
    var qc = /[#&]g=/.test(location.hash) ? codeFromText(location.hash) : '';
    if (!qc) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    UI.pcode = qc;
    if (S.tk || S.links.length) { if (!UI.locked && !(S.acct && S.acct.doi)) { render(); startPair(qc); } }
    else { V = { name: 'login', ptok: '', tab: 'tq' }; if (!first) render(); }
  }
  fromLink(true);
  window.addEventListener('hashchange', function () { fromLink(false); });
  render(); refresh(true);
  if (S.tk) tkMe();
})();
