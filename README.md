# Mubarak-Portfolio

Portfolio site for Ahamed Mubarak, a full-stack developer in Colombo, Sri Lanka. The pitch: I build the product, then I launch the business around it.

**Live:** https://mubarak-d.github.io/Mubarak-Portfolio/

## What it is

A three-page static site: Home, Work and About. Work covers live client sites (zoomies.club, christinajewellers.com, foodcabingalle.com), shipped apps, concepts and experiments. The CV is served as a PDF from the site.

## Features

- Page transitions between pages with Barba.js.
- Smooth scrolling with Lenis.
- A WebGL background built with Three.js.
- Motion animations with the `motion` library, plus a sound and haptics toggle.
- Shared HTML partials (shell, footer) and Phosphor icons inlined at build time by a small Vite plugin.
- Page metadata and Person JSON-LD for search engines.

## Tech stack

Vite, vanilla JavaScript (ES modules), Three.js, Motion, Lenis, Barba.js, Geist fonts. Playwright is a dev dependency.

## Getting started

```bash
npm install
npm run dev       # local dev server
npm run build     # production build in dist/
npm run preview   # serve the build
```

No environment variables. There is no test suite (`npm test` is a placeholder).

## Project structure

```text
index.html, work.html, about.html   The three pages
partials/                           shell.html and footer.html, inlined at build
src/                                main.js, motion.js, gl.js, feel.js, style.css
public/                             Images and the CV PDF
vite.config.js                      Partials and icon inlining, multi-page build
```

## Deployment

`.github/workflows/deploy.yml` builds with Node 22 and publishes to GitHub Pages on every push to `master`. The Vite `base` is `./` because the site is served from a sub-path.
