export const TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const FRAMED = (() => {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
})();
