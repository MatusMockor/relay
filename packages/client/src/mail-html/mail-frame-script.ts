import { FIT_MAIL_RULES } from './fit-mail-width';

const { minZoom, maxPasses, tolerancePx } = FIT_MAIL_RULES;

export const MAIL_FRAME_SCRIPT = `(function () {
  var MIN_ZOOM = ${String(minZoom)};
  var MAX_PASSES = ${String(maxPasses)};
  var TOLERANCE = ${String(tolerancePx)};
  var lastHeight = -1;
  var pending = false;
  var page = document;
  var pageProto = Document.prototype;
  var listen = EventTarget.prototype.addEventListener;
  var measure = Element.prototype.getBoundingClientRect;
  var nextFrame =
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : function (callback) {
          return setTimeout(callback, 16);
        };
  function read(name) {
    return Object.getOwnPropertyDescriptor(pageProto, name).get.call(page);
  }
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
  function unstretch(element) {
    element.style.setProperty('height', 'auto', 'important');
    element.style.setProperty('min-height', '0', 'important');
  }
  function fit(root, body) {
    unstretch(root);
    unstretch(body);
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
    var root = read('documentElement');
    var body = read('body');
    var bridge = window.ReactNativeWebView;
    if (!body || !bridge || typeof bridge.postMessage !== 'function') {
      return;
    }
    fit(root, body);
    var height = Math.ceil(measure.call(root).height);
    if (height === lastHeight) {
      return;
    }
    lastHeight = height;
    bridge.postMessage(JSON.stringify({ type: 'height', value: height }));
  }
  function schedule() {
    if (pending) {
      return;
    }
    pending = true;
    nextFrame(function () {
      pending = false;
      report();
    });
  }
  function watchImages() {
    var images = read('images');
    for (var index = 0; index < images.length; index += 1) {
      listen.call(images[index], 'load', schedule);
      listen.call(images[index], 'error', schedule);
    }
  }
  function start() {
    watchImages();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(schedule).observe(read('documentElement'));
    }
    report();
  }
  listen.call(read('defaultView'), 'load', schedule);
  if (read('readyState') === 'loading') {
    listen.call(page, 'DOMContentLoaded', start);
    return;
  }
  start();
})();
true;
`;
