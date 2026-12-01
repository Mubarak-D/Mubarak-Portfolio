import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';
import barba from '@barba/core';
import Lenis from 'lenis';
import { animate, stagger, frame } from 'motion';
import { initGL } from './gl.js';
import { feel } from './feel.js';
import { reduce, initPage, introHero, primeHero, split, EASE, EASE_IO } from './motion.js';

const html = document.documentElement;
html.classList.add('js');
// SVG filters inside backdrop-filter only render in Chromium; elsewhere .glass stays a frosted blur.
if (navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium')) html.classList.add('liquid');

const gl = initGL(document.getElementById('gl'), { reduce });
const lenis = reduce ? null : new Lenis({ lerp: 0.085, autoRaf: true });
lenis?.on('scroll', (l) => gl?.setScroll(l.progress, l.scroll / innerHeight));
// reduced motion has no Lenis: feed the blob native scroll so it still clears the copy
if (!lenis) addEventListener('scroll', () => gl?.setScroll(0, scrollY / innerHeight), { passive: true });

/* ---------- pointer: glass highlight, hover ticks, blob cursor ---------- */
const INTERACTIVE = 'a, button, [data-row]';
let hovered = null;
addEventListener('pointermove', (e) => {
  const live = e.target.closest?.(INTERACTIVE);
  if (live !== hovered) {
    hovered = live;
    if (live && e.pointerType === 'mouse') feel.hover();
  }
  html.classList.toggle('over-glass', !live && !!gl?.hits(e.clientX, e.clientY));
  const g = e.target.closest?.('.glass');
  if (!g) return;
  frame.render(() => {
    const r = g.getBoundingClientRect();
    g.style.setProperty('--mx', `${e.clientX - r.left}px`);
    g.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
});

/* ---------- taps: click sound + haptic, or splash the glass blob ---------- */
addEventListener('pointerdown', (e) => {
  if (e.target.closest(INTERACTIVE)) return feel.click();
  if (gl?.hits(e.clientX, e.clientY)) {
    gl.poke();
    feel.bloop();
  }
});
const soundBtn = document.querySelector('.nav__sound');
const syncSound = () => soundBtn?.setAttribute('aria-pressed', String(feel.on));
syncSound();
soundBtn?.addEventListener('click', () => {
  feel.toggle();
  syncSound();
});

/* ---------- in-page anchors go through Lenis ---------- */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const t = document.querySelector(a.getAttribute('href'));
  if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 1.6 }) : t.scrollIntoView();
});

/* ---------- liquid nav indicator ---------- */
const navLinks = [...document.querySelectorAll('.nav__link')];
const pill = document.querySelector('.nav__pill');
function setActive(ns, instant) {
  const link = navLinks.find((l) => l.dataset.ns === ns);
  navLinks.forEach((l) => (l === link ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current')));
  if (!link || !pill) return;
  const to = { x: link.offsetLeft, width: link.offsetWidth };
  if (instant || reduce) return animate(pill, to, { duration: 0 });
  animate(pill, to, { type: 'spring', stiffness: 210, damping: 22 });
  animate(pill, { scaleY: [1, 0.62, 1.08, 1] }, { duration: 0.65, ease: EASE });
}
// re-measure once Geist lands: measured against the fallback font the pill comes out the wrong size
document.fonts?.ready.then(() => setActive(document.querySelector('[data-barba="container"]')?.dataset.barbaNamespace, true));
addEventListener('resize', () => setActive(document.querySelector('[data-barba="container"]')?.dataset.barbaNamespace, true));

/* ---------- page lifecycle ---------- */
let cleanups = [];
function mount(container) {
  cleanups = initPage(container);
  const ns = container.dataset.barbaNamespace;
  setActive(ns);
  gl?.setState(ns);
}
const unmount = () => {
  cleanups.forEach((f) => f());
  cleanups = [];
};

/* ---------- transition pieces ---------- */
const curtain = document.querySelector('.curtain');
const label = curtain.querySelector('.curtain__label');
const pointer = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY }), { capture: true });

const LABELS = { home: 'Home', work: 'Work', about: 'About' };
const nsFromUrl = (url) => (/work/.test(url) ? 'work' : /about/.test(url) ? 'about' : 'home');

async function cover(current, nextUrl) {
  const { x, y } = pointer;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  label.textContent = LABELS[nsFromUrl(nextUrl)];
  label._split = null;
  const chars = split(label);
  curtain.style.visibility = 'visible';
  gl?.pulse(1.6);
  feel.whoosh();
  await Promise.all([
    animate(curtain, { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 0.95, ease: EASE_IO }),
    animate(current, { opacity: [1, 0.2], transform: ['scale(1) translateY(0)', 'scale(.92) translateY(-4vh)'], filter: ['blur(0px)', 'blur(8px)'] }, { duration: 0.95, ease: EASE_IO }),
    animate(chars, { transform: ['translateY(120%) rotate(10deg)', 'translateY(0%) rotate(0deg)'] }, { duration: 0.8, ease: EASE, delay: stagger(0.04, { startDelay: 0.3 }) }),
  ]);
}

async function uncover(next) {
  const chars = label._split ?? [];
  primeHero(next);
  await Promise.all([
    animate(chars, { transform: 'translateY(-120%) rotate(-6deg)' }, { duration: 0.6, ease: EASE_IO, delay: stagger(0.03) }),
    animate(curtain, { clipPath: ['inset(0% 0% 0% 0% round 0px)', 'inset(0% 0% 100% 0% round 0px 0px 50% 50%)'] }, { duration: 1.05, ease: EASE_IO, delay: 0.2 }),
    animate(next, { transform: ['translateY(12vh)', 'translateY(0)'] }, { duration: 1.25, ease: EASE, delay: 0.2 }),
  ]);
  curtain.style.visibility = 'hidden';
  next.style.transform = '';
}

/* ---------- first-load preloader ---------- */
async function preload(container) {
  const loader = document.querySelector('.loader');
  let firstVisit = true;
  try {
    firstVisit = !sessionStorage.getItem('seen');
    sessionStorage.setItem('seen', '1');
  } catch {} // storage can be blocked (private mode, sandboxed frames): just show the loader
  if (reduce || !firstVisit) {
    loader.remove();
    gl?.intro();
    return introHero(container);
  }
  primeHero(container);
  const count = loader.querySelector('.loader__count');
  const name = split(loader.querySelector('.loader__name'));
  animate(name, { transform: ['translateY(110%)', 'translateY(0%)'] }, { duration: 0.9, ease: EASE, delay: stagger(0.03) });
  await animate(0, 100, {
    duration: 1.7,
    ease: [0.65, 0, 0.35, 1],
    onUpdate: (v) => {
      count.textContent = String(Math.round(v)).padStart(3, '0');
      loader.style.setProperty('--p', v / 100);
    },
  });
  gl?.intro();
  await animate(loader, { clipPath: ['inset(0% 0% 0% 0%)', 'inset(0% 0% 100% 0%)'] }, { duration: 1, ease: EASE_IO });
  loader.remove();
  return introHero(container);
}

/** Top of page, or a #hash target (e.g. /work.html#expense). Measured from 0 so sticky cards report their natural offset. */
function jumpTo(container, hash) {
  // measure natively from 0: Lenis' own element math uses its stale scroll value from the previous page
  scrollTo(0, 0);
  const t = hash && container.querySelector(`#${CSS.escape(hash)}`);
  const y = t ? t.getBoundingClientRect().top - (parseFloat(getComputedStyle(t).scrollMarginTop) || 0) : 0;
  lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
}

/* ---------- Barba ---------- */
barba.hooks.beforeLeave(unmount);
barba.hooks.after(({ next }) => {
  const t = next.html?.match(/<title>(.*?)<\/title>/);
  if (t) document.title = t[1];
});

barba.init({
  preventRunning: true,
  prevent: ({ el, href }) => el.hasAttribute('data-barba-prevent') || /\.pdf$/.test(href) || el.getAttribute('href')?.startsWith('#'),
  transitions: [
    {
      name: 'liquid',
      once: ({ next }) => {
        mount(next.container);
        jumpTo(next.container, location.hash.slice(1));
        // on a direct #hash load the browser scrolls again by itself and overshoots on sticky cards: redo ours after it
        if (location.hash) addEventListener('load', () => requestAnimationFrame(() => jumpTo(next.container, location.hash.slice(1))), { once: true });
        preload(next.container); // detached: the loader covers the page, Barba needn't wait
      },
      leave: ({ current, next }) => (reduce ? null : cover(current.container, next.url.href)),
      enter: async ({ current, next, trigger }) => {
        // Barba only drops the old container after enter resolves; it would sit above the new page
        current.container.remove();
        mount(next.container);
        lenis?.resize();
        // Barba drops the #hash from its URL, so read it off the clicked link and restore it
        const hash = next.url.hash || (trigger instanceof HTMLAnchorElement ? trigger.hash.slice(1) : '');
        if (hash) history.replaceState(history.state, '', `#${hash}`);
        jumpTo(next.container, hash);
        if (reduce) return;
        await uncover(next.container);
        introHero(next.container); // detached so the next click isn't blocked by the intro
      },
    },
  ],
});

// Barba's default force() is location.assign(), which for a same-page #hash URL only fires
// another popstate and recurses forever. A real reload is what "force" should mean.
barba.force = (href) => {
  history.replaceState(null, '', href);
  location.reload();
};
