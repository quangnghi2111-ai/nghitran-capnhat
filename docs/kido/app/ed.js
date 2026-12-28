/* NT Kido – chữ ký Ed25519 (RFC 8032) cho app điện thoại phụ huynh.
 * Cùng thuật toán với lớp Ed trong NT Kido (Updater.cs): điện thoại ký lệnh bằng khóa riêng, máy tính kiểm bằng khóa công khai.
 * Khóa riêng chỉ nằm trong bộ nhớ của trình duyệt trên điện thoại này, không gửi đi đâu. */
(function (g) {
  'use strict';
  var P = (1n << 255n) - 19n;
  var L = (1n << 252n) + 27742317777372353535851937790883648493n;
  function mod(a) { var r = a % P; return r < 0n ? r + P : r; }
  function pow(b, e, m) { var r = 1n; b %= m; if (b < 0n) b += m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  function inv(a) { return pow(mod(a), P - 2n, P); }
  var D = mod(-121665n * inv(121666n));
  var I = pow(2n, (P - 1n) / 4n, P);
  function recoverX(y, sign) {
    var x2 = mod((y * y - 1n) * inv(D * y * y + 1n));
    if (x2 === 0n) return sign ? null : 0n;
    var x = pow(x2, (P + 3n) / 8n, P);
    if (mod(x * x - x2) !== 0n) x = mod(x * I);
    if (mod(x * x - x2) !== 0n) return null;
    if (Number(x & 1n) !== sign) x = P - x;
    return x;
  }
  var By = mod(4n * inv(5n)), Bx = recoverX(By, 0), B = [Bx, By, 1n, mod(Bx * By)];
  function add(p, q) {
    var a = mod((p[1] - p[0]) * (q[1] - q[0])), b = mod((p[1] + p[0]) * (q[1] + q[0]));
    var c = mod(p[3] * 2n * D * q[3]), d = mod(p[2] * 2n * q[2]);
    var e = b - a, f = d - c, gg = d + c, h = b + a;
    return [mod(e * f), mod(gg * h), mod(f * gg), mod(e * h)];
  }
  function mul(s, p) { var q = [0n, 1n, 1n, 0n]; while (s > 0n) { if (s & 1n) q = add(q, p); p = add(p, p); s >>= 1n; } return q; }
  function le(v, n) { var b = new Uint8Array(n); for (var i = 0; i < n; i++) { b[i] = Number(v & 255n); v >>= 8n; } return b; }
  function fromLe(b) { var v = 0n; for (var i = b.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[i]); return v; }
  function encode(p) { var zi = inv(p[2]), x = mod(p[0] * zi), y = mod(p[1] * zi), b = le(y, 32); if (x & 1n) b[31] |= 0x80; return b; }
  function concat(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
    return out;
  }
  function sha512() { return g.crypto.subtle.digest('SHA-512', concat([].slice.call(arguments))).then(function (b) { return new Uint8Array(b); }); }
  function secret(seed) {
    return sha512(seed).then(function (h) {
      var a = h.slice(0, 32); a[0] &= 248; a[31] &= 127; a[31] |= 64;
      return { a: fromLe(a), prefix: h.slice(32) };
    });
  }
  function hex(b) { return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function unhex(s) { var b = new Uint8Array(s.length / 2); for (var i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16); return b; }
  function utf8(s) { return new TextEncoder().encode(s); }

  function publicKey(seed) { return secret(seed).then(function (s) { return encode(mul(s.a, B)); }); }
  function sign(seed, msg) {
    var s, A, R, r;
    return secret(seed).then(function (x) {
      s = x; A = encode(mul(s.a, B));
      return sha512(s.prefix, msg);
    }).then(function (h) {
      r = fromLe(h) % L; R = encode(mul(r, B));
      return sha512(R, A, msg);
    }).then(function (h) {
      var k = fromLe(h) % L, S = (r + k * s.a) % L;
      return concat([R, le(S, 32)]);
    });
  }
  function sha256hex(text) { return g.crypto.subtle.digest('SHA-256', utf8(text)).then(function (b) { return hex(new Uint8Array(b)); }); }
  function hmac256hex(key, text) {
    return g.crypto.subtle.importKey('raw', utf8(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return g.crypto.subtle.sign('HMAC', k, utf8(text)); })
      .then(function (b) { return hex(new Uint8Array(b)); });
  }
  g.NTEd = { publicKey: publicKey, sign: sign, hex: hex, unhex: unhex, utf8: utf8, sha256hex: sha256hex, hmac256hex: hmac256hex };
})(typeof window !== 'undefined' ? window : globalThis);
