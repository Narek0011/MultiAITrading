// Builds every logo PNG in public/img from assets/brand/logo-mark.svg (run: node scripts/build-logo.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const root = new URL('..', import.meta.url);
const mark = readFileSync(new URL('assets/brand/logo-mark.svg', root), 'utf8');
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const MW = 512, MH = 356;
const fonts = ['Montserrat-ExtraBold.ttf', 'Montserrat-SemiBold.ttf'].map((f) => new URL(`assets/fonts/${f}`, root).pathname);

/** The mark scaled into a box of width w, placed at x, y. */
const place = (x, y, w) => `<g transform="translate(${x} ${y}) scale(${w / MW})">${inner}</g>`;
const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Montserrat' } }).render().asPng();
const out = (name, buf) => {
  writeFileSync(new URL(`public/img/${name}`, root), buf);
  console.log(`${name}: ${buf.length} bytes`);
};
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// Transparent marks.
out('logo-mark-256.png', png(svg(MW, MH, place(0, 0, MW)), 256));
out('logo-mark.png', png(svg(MW, MH, place(0, 0, MW)), 534));

// App icons: the mark on black with a soft gold glow.
// `fill` = share of the icon width the mark takes; tiny icons need a bigger mark to stay readable.
const icon = (rounded, fill) => {
  const w = Math.round(512 * fill), h = Math.round((w * MH) / MW);
  return svg(512, 512, `<defs><radialGradient id="g" cx="50%" cy="58%" r="58%"><stop offset="0" stop-color="#3a2c10"/><stop offset="0.6" stop-color="#0d0a05"/><stop offset="1" stop-color="#050505"/></radialGradient></defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#g)"/>${place((512 - w) / 2, (512 - h) / 2, w)}`);
};
out('icon-512.png', png(icon(false, 0.84), 512));
out('apple-touch-icon.png', png(icon(false, 0.84), 180));
out('favicon.png', png(icon(true, 0.96), 64));

// Full logo: mark, "MultiAI" wordmark and TRADING between two gold lines.
const full = svg(728, 641, `<defs><linearGradient id="ai" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98d3c"/><stop offset="0.52" stop-color="#f1d58f"/><stop offset="1" stop-color="#c9a04f"/></linearGradient></defs>
  ${place(94, 0, 540)}
  <text x="364" y="548" text-anchor="middle" font-family="Montserrat" font-weight="800" font-size="150" letter-spacing="-3"><tspan fill="#ffffff">Multi</tspan><tspan fill="url(#ai)">AI</tspan></text>
  <rect x="40" y="603" width="120" height="5" rx="2.5" fill="url(#ai)"/><rect x="568" y="603" width="120" height="5" rx="2.5" fill="url(#ai)"/>
  <text x="364" y="623" text-anchor="middle" font-family="Montserrat" font-weight="600" font-size="46" letter-spacing="26" fill="#ffffff" fill-opacity="0.85">TRADING</text>`);
out('logo-full.png', png(full, 728));
