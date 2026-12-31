(function () {
  // Only within this isolated Next.js application. Do not install a global
  // service worker or alter other apps on this shared origin.
  const base = '/salfanet';
  function map(value) {
    if (typeof value !== 'string' && !(value instanceof URL)) return value;
    try {
      const url = new URL(value, location.origin);
      if (url.origin !== location.origin || url.pathname === base || url.pathname.startsWith(base + '/')) return value;
      if (!/^\/(api|uploads|downloads|pwa|images|leaflet)(\/|$)/.test(url.pathname)) return value;
      return base + url.pathname + url.search + url.hash;
    } catch (_) { return value; }
  }
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    if (input instanceof Request) return nativeFetch(input, init);
    return nativeFetch(map(input), init);
  };
  const nativeOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return nativeOpen.call(this, method, map(url), ...rest);
  };
  const openWindow = window.open;
  window.open = function (url, ...args) { return openWindow.call(window, map(url), ...args); };
})();
