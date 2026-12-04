import { FIT_MAIL_RULES } from './fit-mail-width';

const { minZoom, maxPasses, tolerancePx } = FIT_MAIL_RULES;

export const MAIL_FRAME_SCRIPT = `(function () {
  var MIN_ZOOM = ${String(minZoom)};
  var MAX_PASSES = ${String(maxPasses)};
  var TOLERANCE = ${String(tolerancePx)};
  var lastHeight = -1;
  function zoomOf(body) {
    var value = parseFloat(body.style.getPropertyValue('zoom'));
    return isFinite(value) && value > 0 ? value : 1;
  }
  function overflows(root) {
    return root.clientWidth > 0 && root.scrollWidth - root.clientWidth > TOLERANCE;
  }
  function fitted(zoom, root) {
    return Math.max(MIN_ZOOM, Math.floor(((zoom * root.clientWidth) / root.scrollWidth) * 1000) / 1000);
  }
  function shrink(root, body) {
    for (var pass = 0; pass < MAX_PASSES && overflows(root); pass += 1) {
      var zoom = zoomOf(body);
      if (zoom <= MIN_ZOOM) {
        return;
      }
      body.style.setProperty('zoom', String(fitted(zoom, root)));
    }
  }
  function fit(root, body) {
    root.style.setProperty('overflow', 'hidden', 'important');
    body.style.setProperty('overflow', 'visible', 'important');
    body.style.removeProperty('zoom');
    shrink(root, body);
    if (overflows(root) && zoomOf(body) > MIN_ZOOM) {
      body.style.setProperty('zoom', String(MIN_ZOOM));
    }
    if (overflows(root)) {
      root.style.setProperty('overflow-x', 'auto', 'important');
    }
  }
  function report() {
    var root = document.documentElement;
    var bridge = window.ReactNativeWebView;
    if (!document.body || !bridge) {
      return;
    }
    fit(root, document.body);
    var height = Math.ceil(root.scrollHeight);
    if (height === lastHeight) {
      return;
    }
    lastHeight = height;
    bridge.postMessage(JSON.stringify({ type: 'height', value: height }));
  }
  function watchImages() {
    var images = document.images;
    for (var index = 0; index < images.length; index += 1) {
      images[index].addEventListener('load', report);
      images[index].addEventListener('error', report);
    }
  }
  function start() {
    watchImages();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(report).observe(document.documentElement);
    }
    report();
  }
  window.addEventListener('load', report);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
    return;
  }
  start();
})();
true;
`;
