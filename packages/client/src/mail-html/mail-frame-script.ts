import { FIT_MAIL_RULES } from './fit-mail-width';

const { minZoom, maxPasses, tolerancePx } = FIT_MAIL_RULES;

export const MAIL_FRAME_SCRIPT = `(function () {
  var MIN_ZOOM = ${String(minZoom)};
  var MAX_PASSES = ${String(maxPasses)};
  var TOLERANCE = ${String(tolerancePx)};
  var lastHeight = -1;
  var viewportChanged = false;
  var contentChanged = true;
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
  function heightOf(root, cause, viewport) {
    var box = Math.ceil(measure.call(root).height);
    var scrolled = Math.ceil(root.scrollHeight);
    var overflowing = cause === 'resize' || scrolled > viewport + 1;
    return overflowing ? Math.max(box, scrolled) : box;
  }
  function report() {
    var root = read('documentElement');
    var body = read('body');
    var bridge = window.ReactNativeWebView;
    if (!body || !bridge || typeof bridge.postMessage !== 'function') {
      return;
    }
    var cause = viewportChanged && !contentChanged ? 'resize' : 'content';
    viewportChanged = false;
    contentChanged = false;
    fit(root, body);
    var height = heightOf(root, cause, window.innerHeight);
    if (height === lastHeight) {
      return;
    }
    lastHeight = height;
    bridge.postMessage(JSON.stringify({ type: 'height', value: height, cause: cause }));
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
  function changed() {
    contentChanged = true;
    schedule();
  }
  function resized() {
    viewportChanged = true;
    schedule();
  }
  function watchImages() {
    var images = read('images');
    for (var index = 0; index < images.length; index += 1) {
      listen.call(images[index], 'load', changed);
      listen.call(images[index], 'error', changed);
    }
  }
  function watchFonts() {
    var fonts = Object.getOwnPropertyDescriptor(pageProto, 'fonts');
    var faces = fonts && fonts.get ? fonts.get.call(page) : null;
    if (faces) {
      listen.call(faces, 'loadingdone', changed);
    }
  }
  function watchContent(root) {
    if (typeof MutationObserver === 'function') {
      new MutationObserver(changed).observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(schedule).observe(root);
    }
  }
  function start() {
    watchImages();
    watchFonts();
    watchContent(read('documentElement'));
    report();
  }
  listen.call(read('defaultView'), 'load', changed);
  listen.call(read('defaultView'), 'resize', resized);
  if (read('readyState') === 'loading') {
    listen.call(page, 'DOMContentLoaded', start);
    return;
  }
  start();
})();
true;
`;
