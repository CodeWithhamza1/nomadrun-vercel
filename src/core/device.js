export const TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* started from the home screen or the desktop, not in a browser tab */
export const installed = () =>
  ['fullscreen', 'standalone', 'minimal-ui'].some(
    (m) => matchMedia(`(display-mode: ${m})`).matches && !(m === 'fullscreen' && document.fullscreenElement)
  ) || navigator.standalone === true;
export const FRAMED = (() => {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
})();
