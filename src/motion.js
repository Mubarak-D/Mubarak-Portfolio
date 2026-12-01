// Page-level choreography built on motion.dev (vanilla API).
// Every initializer returns cleanup functions so Barba can tear a page down cleanly.
import { animate, scroll, inView, stagger, clamp } from 'motion';

export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fine = matchMedia('(pointer: fine)').matches;
export const EASE = [0.22, 1, 0.36, 1];
export const EASE_IO = [0.76, 0, 0.24, 1];
const wide = () => matchMedia('(min-width: 768px)').matches;

/** Wrap words (and optionally chars) in masked spans, preserving inline children like <em>. */
export function split(el, chars = true) {
  if (el._split) return el._split;
  el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
  const out = [];
  const walk = (node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 1) {
        if (n.tagName !== 'BR') walk(n);
        continue;
      }
      if (n.nodeType !== 3) continue;
      const frag = document.createDocumentFragment();
      for (const part of n.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(' ');
          continue;
        }
        const w = document.createElement('span');
        w.className = 'w';
        w.setAttribute('aria-hidden', 'true');
        for (const piece of chars ? [...part] : [part]) {
          const c = document.createElement('span');
          c.className = 'c';
          c.textContent = piece;
          w.append(c);
          out.push(c);
        }
        frag.append(w);
      }
      n.replaceWith(frag);
    }
  };
  walk(el);
  return (el._split = out);
}

/** Hero entrance: chars spring up out of their masks, then supporting copy fades in. */
export function introHero(scope) {
  const titles = [...scope.querySelectorAll('[data-hero]')];
  const chars = titles.flatMap((el) => split(el));
  const fades = scope.querySelectorAll('[data-hero-fade]');
  if (reduce) return Promise.resolve();
  titles.forEach((t) => (t.style.opacity = 1));
  const a = animate(
    chars,
    { transform: ['translateY(115%) rotate(14deg) scaleY(1.4)', 'translateY(0%) rotate(0deg) scaleY(1)'] },
    // long headlines finish in ~1.2s total regardless of length
    { type: 'spring', stiffness: 140, damping: 17, mass: 0.9, delay: stagger(Math.min(0.04, 1.2 / chars.length)) }
  );
  const b = animate(
    fades,
    { opacity: [0, 1], transform: ['translateY(28px)', 'translateY(0px)'], filter: ['blur(12px)', 'blur(0px)'] },
    { duration: 1.1, ease: EASE, delay: stagger(0.08, { startDelay: 0.45 }) }
  );
  return Promise.all([a, b]);
}

/** Hide hero parts before the curtain lifts so nothing flashes. */
export function primeHero(scope) {
  if (reduce) return;
  scope.querySelectorAll('[data-hero]').forEach((el) => {
    split(el).forEach((c) => (c.style.transform = 'translateY(115%)'));
    el.style.opacity = 1;
  });
  scope.querySelectorAll('[data-hero-fade]').forEach((f) => (f.style.opacity = 0));
}

/** Headings marked data-split rise char-by-char (or word-by-word) when scrolled into view. */
function revealText(scope) {
  return [...scope.querySelectorAll('[data-split]')].map((el) => {
    const words = el.dataset.split === 'words';
    const parts = split(el, !words);
    if (reduce) return null;
    parts.forEach((p) => (p.style.transform = 'translateY(115%)'));
    return inView(
      el,
      () => {
        animate(
          parts,
          { transform: ['translateY(115%) rotate(8deg)', 'translateY(0%) rotate(0deg)'] },
          { duration: 1, ease: EASE, delay: stagger(words ? 0.05 : 0.022) }
        );
      },
      { amount: 0.35 }
    );
  });
}

/** Generic fade/blur/rise reveal. data-reveal="stagger" staggers direct children instead. */
function reveal(scope) {
  return [...scope.querySelectorAll('[data-reveal]')].map((el) => {
    const group = el.dataset.reveal === 'stagger';
    const targets = group ? [...el.children] : [el];
    if (group) el.style.opacity = 1;
    if (reduce) {
      targets.forEach((t) => (t.style.opacity = 1));
      return null;
    }
    targets.forEach((t) => (t.style.opacity = 0));
    return inView(
      el,
      () => {
        animate(
          targets,
          { opacity: [0, 1], transform: ['translateY(48px) scale(.97)', 'translateY(0px) scale(1)'], filter: ['blur(10px)', 'blur(0px)'] },
          { duration: 1.1, ease: EASE, delay: stagger(0.09) }
        );
      },
      { amount: 0.2 }
    );
  });
}

/** Scroll-scrubbed paragraph: each word lights up as you read down the page. */
function scrub(scope) {
  return [...scope.querySelectorAll('[data-scrub]')].map((el) => {
    const words = split(el, false);
    if (reduce) return null;
    const n = words.length;
    return scroll(
      (p) => {
        for (let i = 0; i < n; i++) {
          const v = clamp(0, 1, p * n * 1.2 - i);
          words[i].style.opacity = 0.13 + 0.87 * v;
          words[i].style.transform = `translateY(${(1 - v) * 0.12}em)`;
        }
      },
      { target: el, offset: ['start 85%', 'end 55%'] }
    );
  });
}

/** Spring-loaded magnetic pull toward the cursor. */
function magnetic(scope) {
  if (!fine || reduce) return [];
  return [...scope.querySelectorAll('[data-magnetic]')].map((el) => {
    const k = parseFloat(el.dataset.magnetic) || 0.3;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      animate(
        el,
        { x: (e.clientX - r.left - r.width / 2) * k, y: (e.clientY - r.top - r.height / 2) * k },
        { type: 'spring', stiffness: 320, damping: 22, mass: 0.5 }
      );
    };
    const leave = () => animate(el, { x: 0, y: 0 }, { type: 'spring', stiffness: 180, damping: 11 });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  });
}

/** 3D pointer tilt with an inner layer that counter-moves for depth. */
function tilt(scope) {
  if (!fine || reduce) return [];
  return [...scope.querySelectorAll('[data-tilt]')].map((el) => {
    const inner = el.querySelector('[data-tilt-inner]');
    const max = parseFloat(el.dataset.tilt) || 8;
    const spring = { type: 'spring', stiffness: 160, damping: 18 };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      animate(el, { rotateY: px * max, rotateX: -py * max }, spring);
      if (inner) animate(inner, { x: px * -24, y: py * -24, scale: 1.08 }, spring);
    };
    const leave = () => {
      animate(el, { rotateY: 0, rotateX: 0 }, spring);
      if (inner) animate(inner, { x: 0, y: 0, scale: 1 }, spring);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  });
}

function counters(scope) {
  return [...scope.querySelectorAll('[data-count]')].map((el) => {
    const to = parseFloat(el.dataset.count);
    if (reduce) {
      el.textContent = to;
      return null;
    }
    el.textContent = '0';
    return inView(el, () => {
      animate(0, to, { duration: 1.8, ease: EASE, onUpdate: (v) => (el.textContent = Math.round(v)) });
    });
  });
}

/** Pinned horizontal pan: vertical scroll drives the track sideways. Phones too, when a card fits the screen. */
function hpan(scope) {
  return [...scope.querySelectorAll('[data-hpan]')].map((el) => {
    if (reduce) return null;
    el.classList.add('is-pinned');
    const track = el.querySelector('.hpan__track');
    const bar = el.querySelector('.hpan__bar');
    // short phones: a pinned card taller than the screen would hide its own text, so keep the plain stack
    if (!wide() && track.offsetHeight > innerHeight - 64) {
      el.classList.remove('is-pinned');
      return null;
    }
    let dist = 0;
    let w = 0;
    const measure = () => {
      // phones fire resize on every URL-bar show/hide; re-measuring then would jump the page mid-scroll
      if (innerWidth === w) return;
      w = innerWidth;
      dist = track.scrollWidth - innerWidth;
      el.style.height = `${dist + innerHeight}px`;
    };
    measure();
    addEventListener('resize', measure);
    const stop = scroll(
      (p) => {
        track.style.transform = `translate3d(${-p * dist}px,0,0)`;
        if (bar) bar.style.transform = `scaleX(${p})`;
      },
      { target: el, offset: ['start start', 'end end'] }
    );
    return () => {
      stop();
      removeEventListener('resize', measure);
    };
  });
}

/** Single marquee per page; scrolls at one steady speed. */
function marquee(scope) {
  return [...scope.querySelectorAll('[data-marquee]')].map((el) => {
    const track = el.querySelector('.marquee__track');
    for (const n of [...track.children]) {
      const copy = n.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.append(copy);
    }
    if (reduce) return null;
    const ctl = animate(track, { x: ['0%', '-50%'] }, { duration: 38, ease: 'linear', repeat: Infinity });
    return () => ctl.stop();
  });
}

/** Rows fill from whichever edge the cursor entered through. */
function rows(scope) {
  return [...scope.querySelectorAll('[data-row]')].map((row) => {
    const edge = (e) => {
      const r = row.getBoundingClientRect();
      row.style.setProperty('--o', e.clientY - r.top < r.height / 2 ? 'top' : 'bottom');
    };
    const enter = (e) => {
      edge(e);
      row.classList.add('is-hover');
    };
    const leave = (e) => {
      edge(e);
      row.classList.remove('is-hover');
    };
    row.addEventListener('pointerenter', enter);
    row.addEventListener('pointerleave', leave);
    return () => {
      row.removeEventListener('pointerenter', enter);
      row.removeEventListener('pointerleave', leave);
    };
  });
}

/** Sticky card stack: earlier cards recede and dim as later ones slide over them. */
function stack(scope) {
  return [...scope.querySelectorAll('[data-stack]')].map((el) => {
    if (reduce || !wide()) return null;
    const cards = [...el.querySelectorAll('.stack-card')];
    const n = cards.length;
    return scroll(
      (p) => {
        cards.forEach((c, i) => {
          const start = i / n;
          const local = clamp(0, 1, (p - start) / (1 - start));
          c.style.transform = `scale(${1 - (n - 1 - i) * 0.04 * local})`;
          c.style.setProperty('--dim', ((n - 1 - i) / n) * local * 0.9);
        });
      },
      { target: el, offset: ['start start', 'end end'] }
    );
  });
}

/**
 * Phones skip the sticky stack (long cards would cover copy mid-read). Instead each card rises in as it
 * enters and settles back, same scale + dim language, only once its bottom is well into the top third.
 */
function cardFlow(scope) {
  if (reduce || wide()) return [];
  return [...scope.querySelectorAll('.stack-card, .hpan:not(.is-pinned) .biz')].flatMap((el) => {
    let enter = 0;
    let exit = 0;
    const paint = () => {
      el.style.opacity = 0.35 + 0.65 * enter;
      el.style.transform = `translateY(${(1 - enter) * 56}px) scale(${(0.94 + 0.06 * enter) * (1 - 0.05 * exit)})`;
      el.style.setProperty('--dim', exit * 0.6);
    };
    return [
      scroll((p) => ((enter = p), paint()), { target: el, offset: ['start end', 'start 65%'] }),
      scroll((p) => ((exit = p), paint()), { target: el, offset: ['end 30%', 'end start'] }),
    ];
  });
}

/** Architecture diagrams: nodes pop, connectors draw. */
function flows(scope) {
  return [...scope.querySelectorAll('[data-flow]')].map((el) => {
    if (reduce) return null;
    const nodes = el.querySelectorAll('.flow__node');
    const links = el.querySelectorAll('.flow__link');
    nodes.forEach((n) => (n.style.opacity = 0));
    links.forEach((l) => (l.style.transform = 'scaleX(0)'));
    return inView(
      el,
      () => {
        animate(nodes, { opacity: [0, 1], transform: ['scale(.6)', 'scale(1)'] }, { type: 'spring', stiffness: 260, damping: 16, delay: stagger(0.18) });
        animate(links, { transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 0.7, ease: EASE_IO, delay: stagger(0.18, { startDelay: 0.12 }) });
      },
      { amount: 0.5 }
    );
  });
}

/** Clip-path reveal for portraits/screenshots. */
function unveil(scope) {
  return [...scope.querySelectorAll('[data-unveil]')].map((el) => {
    if (reduce) return null;
    const img = el.querySelector('img');
    const from = 'inset(100% 0% 0% 0% round 28px)';
    el.style.clipPath = from;
    // observe the parent: a fully clipped element has zero visible area to IntersectionObserver
    return inView(
      el.parentElement,
      () => {
        animate(el, { clipPath: [from, 'inset(0% 0% 0% 0% round 28px)'] }, { duration: 1.4, ease: EASE_IO });
        if (img) animate(img, { scale: [1.5, 1] }, { duration: 1.8, ease: EASE });
      },
      { amount: 0.3 }
    );
  });
}

/** Footer wordmark: letters climb out of the floor as the footer scrolls in. */
function giant(scope) {
  return [...scope.querySelectorAll('[data-giant]')].map((el) => {
    const chars = split(el);
    if (reduce) return null;
    return scroll(
      (p) => {
        chars.forEach((c, i) => {
          const v = clamp(0, 1, p * 1.6 - i * 0.07);
          c.style.transform = `translateY(${(1 - v) * 100}%) rotate(${(1 - v) * (i % 2 ? 10 : -10)}deg)`;
        });
      },
      { target: el.parentElement, offset: ['start end', 'end end'] }
    );
  });
}

/** Mount everything for a page container; returns cleanups. */
export function initPage(scope) {
  return [revealText, reveal, scrub, magnetic, tilt, counters, hpan, cardFlow, marquee, rows, stack, flows, unveil, giant]
    .flatMap((fn) => fn(scope))
    .filter((f) => typeof f === 'function');
}
