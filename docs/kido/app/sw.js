// NT Kido – app phụ huynh: lưu sẵn vỏ trang để mở nhanh; dữ liệu máy luôn lấy mới từ máy chủ.
var C = 'ntkido-app-v1';
var FILES = ['./', 'index.html', 'app.js', 'ed.js', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== C; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // mạng trước, mất mạng mới dùng bản lưu – để bản sửa mới tới điện thoại ngay
  e.respondWith(fetch(e.request).then(function (r) {
    var cp = r.clone(); caches.open(C).then(function (c) { c.put(e.request, cp); }); return r;
  }).catch(function () { return caches.match(e.request); }));
});
