import { node } from '../ui.mjs';

// Label centres in the map viewBox. Small provinces have a callout to the coast.
// These are typesetting coordinates, never locations of offices.
const regions = [
  ['BC', 'British Columbia', 109, 417],
  ['AB', 'Alberta', 193, 458],
  ['SK', 'Saskatchewan', 268, 466],
  ['MB', 'Manitoba', 347, 462],
  ['ON', 'Ontario', 461, 526],
  ['QC', 'Quebec', 569, 462],
  ['NB', 'New Brunswick', 639, 624, 680, 535],
  ['NS', 'Nova Scotia', 755, 616, 730, 533],
  ['PE', 'Prince Edward Island', 809, 509, 715, 520],
  ['NL', 'Newfoundland', 746, 350, 759, 446],
  ['YT', 'Yukon Territory', 100, 251],
  ['NT', 'Northwest Territories', 269, 287]
];
const scale = [
  [0, '0'], [1, '1–9'], [10, '10–99'], [100, '100–999'],
  [1000, '1,000–2,999'], [3000, '3,000+']
];
const number = new Intl.NumberFormat('en-CA');
const fmt = value => number.format(value);
const openings = n => fmt(n) + (n === 1 ? ' opening' : ' openings');
const level = n => scale.findLastIndex(([minimum]) => n >= minimum);

// Map colours use a fixed scale so a shade always means the same count range.
// The chart includes all decades for the chosen area, even on a single-decade map.
export function mapSeries({ counts, decades, province = '', decade = '' }) {
  const areas = regions.map(([code, name, ...label]) => {
    const count = counts[code] ?? 0;
    return { code, name, label, count, shade: level(count) };
  });
  const years = [...Object.keys(decades), decade]
    .filter(key => /^[12]\d{2}0$/.test(key)).map(Number).sort((a, b) => a - b);
  const bars = [];
  for (let year = years[0]; year <= years.at(-1); year += 10) {
    bars.push({ key: String(year), count: decades[year] ?? 0 });
  }
  const selected = areas.find(r => r.code === province);
  const total = selected?.count ?? areas.reduce((sum, r) => sum + r.count, 0);
  const peak = Math.max(0, ...bars.map(r => r.count));
  return { areas, total, region: selected?.name ?? 'All regions', bars, peak };
}

function svg(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [attr, value] of Object.entries(attrs)) el.setAttribute(attr, value);
  return el;
}

function button(id, text, cls, selected, handler) {
  const el = node('button', text, cls);
  el.type = 'button';
  el.dataset.mapControl = id;
  el.setAttribute('aria-pressed', String(selected));
  el.addEventListener('click', handler);
  return el;
}

function drawArea(area, selected, activate) {
  const { code, name, label: [x, y, toX, toY], shade, count } = area;
  const g = svg('g', { class: 'pm-region', 'data-iso': code, 'data-ink': shade, 'data-selected': selected });
  const title = svg('title', {});
  title.textContent = name + ' · ' + openings(count);
  g.append(title, svg('path', { class: 'pm-land', d: land[code], 'fill-rule': 'evenodd' }));
  if (toX) {
    g.append(svg('line', { x1: x, y1: y, x2: toX, y2: toY }));
  }
  const tag = svg('g', { transform: 'translate(' + x + ' ' + y + ')' });
  const abbr = svg('text', { y: -2 });
  abbr.textContent = code;
  const value = svg('text', { y: 21, class: 'pm-count' });
  value.textContent = fmt(count);
  tag.append(svg('rect', { x: -34, y: -27, width: 68, height: 56, rx: 6 }), abbr, value);
  g.append(tag);
  g.addEventListener('click', activate);
  return g;
}

function chart({ bars, peak, region }, { decade, onDecade }) {
  const wrap = node('div', undefined, 'pm-history');
  const heading = node('div', undefined, 'pm-heading');
  const label = node('label', 'Decade');
  const select = node('select');
  select.dataset.mapControl = 'decade';
  select.add(new Option('All decades', ''));
  for (const { key, count } of bars) select.add(new Option(key + 's · ' + fmt(count), key));
  select.value = decade;
  select.addEventListener('change', () => onDecade(select.value));
  label.append(select);
  const description = node('div', undefined, 'pm-byline');
  description.append(node('strong', region), node('span', 'Openings by decade'));
  heading.append(description, label);
  wrap.append(heading);
  if (!bars.length) return wrap;

  const plot = node('div', undefined, 'pm-bars');
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-label', 'Recorded openings by decade in ' + region + '. Use arrow keys to move and Enter to choose.');
  const controls = bars.map(({ key, count }, i) => {
    const chosen = decade === key;
    const bar = button('d-' + key, undefined, 'pm-bar', chosen, () => onDecade(chosen ? '' : key));
    bar.tabIndex = chosen || (!decade && !i) ? 0 : -1;
    bar.dataset.label = key + 's · ' + fmt(count);
    bar.setAttribute('aria-label', key + 's, ' + openings(count));
    const stick = node('span');
    if (count) stick.style.height = (100 * count / peak) + '%';
    bar.append(stick);
    bar.addEventListener('keydown', e => {
      const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: bars.length - 1 }[e.key];
      if (next === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (controls[next]) {
        bar.tabIndex = -1;
        controls[next].tabIndex = 0;
        controls[next].focus();
      }
    });
    plot.append(bar);
    return bar;
  });
  const axis = node('div', undefined, 'pm-axis');
  axis.setAttribute('aria-hidden', 'true');
  axis.append(node('span', bars[0].key + 's'));
  if (peak) {
    const highs = bars.filter(b => b.count === peak).map(b => b.key + 's');
    axis.append(node('span', 'Peak ' + fmt(peak) + (highs.length === 1 ? ' in the ' + highs[0] : ' · tied')));
  }
  if (bars.length > 1) axis.append(node('span', bars.at(-1).key + 's'));
  wrap.append(plot, axis);
  return wrap;
}

export function renderMap(container, options) {
  const { province, decade, onProvince } = options;
  const data = mapSeries(options);
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.mapControl : null;
  const root = node('div', undefined, 'pm-archive-map');
  const layout = node('div', undefined, 'pm-layout');
  const figure = node('div', undefined, 'pm-figure');
  const period = decade ? decade + 's' : 'All decades';
  const summary = node('div', undefined, 'pm-map-total');
  summary.setAttribute('role', 'status');
  summary.append(node('strong', openings(data.total)), node('span', data.region + ' · ' + period));
  // The paired HTML buttons give every region a full-size keyboard and touch target.
  const drawing = svg('svg', { viewBox: '0 0 860 690', 'aria-hidden': 'true', focusable: 'false' });
  drawing.append(svg('path', { class: 'pm-graticule', d: grid }));
  const legend = node('div', undefined, 'pm-legend');
  legend.setAttribute('aria-hidden', 'true');
  scale.forEach(([, range], i) => {
    const key = node('span', range);
    key.dataset.ink = i;
    legend.append(key);
  });
  const controls = node('div', undefined, 'pm-places');
  const heading = node('div', undefined, 'pm-heading');
  heading.append(node('strong', 'Regions · ' + period),
    button('all', 'All regions', 'pm-all', !province, () => onProvince('')));
  const list = node('div', undefined, 'pm-area-list');
  for (const area of data.areas) {
    const { code, name, count, shade } = area;
    const chosen = code === province;
    const activate = () => onProvince(chosen ? '' : code);
    const group = drawArea(area, chosen, activate);
    drawing.append(group);
    const btn = button('p-' + code, undefined, 'pm-choice', chosen, activate);
    btn.dataset.ink = shade;
    btn.setAttribute('aria-label', name + ', ' + openings(count) + ', ' + period);
    btn.append(node('span', code, 'pm-abbr'), node('span', name), node('strong', fmt(count)));
    for (const el of [btn, group]) {
      for (const evt of ['pointerenter', 'focus', 'pointerleave', 'blur']) {
        el.addEventListener(evt, () => {
          const on = evt === 'pointerenter' || evt === 'focus';
          btn.classList.toggle('pm-hover', on);
          group.classList.toggle('pm-hover', on);
        });
      }
    }
    list.append(btn);
  }
  controls.append(heading, list);
  figure.append(summary, drawing, legend);
  layout.append(chart(data, options), figure, controls);
  const caption = node('p', undefined, 'pm-notes');
  const source = node('a', 'Natural Earth');
  source.href = 'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/';
  caption.append('Counts include reopenings. Each area follows its archive label. The Northwest Territories group includes places in today’s Nunavut. Modern outlines from ', source,
    ' show regions only. The records have no coordinates for individual offices.');
  root.append(layout, caption);
  container.replaceChildren(root);
  if (focused) {
    const next = [...root.querySelectorAll('[data-map-control]')].find(el => el.dataset.mapControl === focused);
    next?.focus({ preventScroll: true });
  }
}

// Natural Earth 1:50m Admin 1 (with lakes), v5.1.1, public domain.
// https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_admin_1_states_provinces_lakes.zip
// SHA-256 2506a9fad6b5de40d6fe096e341d32ced112d58ac5dd3eb85b907bb16942e6bc.
// Canada only, merge NT and NU for archive grouping. Spherical Lambert conformal
// conic (49° and 77° N, 96° W), rounded and simplified at map scale. Graticule 10°.
const grid = 'M-375 266 -337 334 -292 398 -241 457 -185 512 -124 561 -59 603 10 640 82 670 156 693 233 709 310 717 389 719 466 712 543 699 618 678 691 651 762 616 828 576 890 529 948 476 1001 418 1047 356 1088 289M-228 191 -197 246 -161 297 -121 344 -76 388 -27 427 25 461 80 490 138 514 198 533 259 545 321 552 383 553 446 548 507 537 567 521 626 499 682 471 735 439 785 401 831 359 873 313 910 263 943 210M-85 119 -62 160 -35 199 -4 235 30 268 67 298 106 324 148 346 192 364 237 378 284 388 331 393 378 393 426 390 472 382 518 369 562 352 605 331 645 307 683 278 718 246 750 211 778 173 803 133M55 47 71 76 90 102 111 127 134 150 160 170 187 188 216 203 246 216 277 225 309 232 341 235 373 236 406 233 438 228 469 219 499 208 529 193 556 176 582 157 606 135 628 111 648 85 665 57M199 -26 208 -11 218 4 229 17 241 29 255 40 269 49 284 57 300 64 317 69 334 72 351 74 368 75 385 73 403 70 419 66 435 59 451 52 466 43 479 32 492 21 504 8 514 -6 523 -21M-377 542 345 -94M-266 650 348 -91M-139 739 351 -89M0 807 354 -87M147 853 357 -86M301 874 361 -86M455 872 365 -86M608 845 368 -86M754 795 372 -88M891 723 375 -89M1014 630 378 -92M1122 519 380 -94';
const land = {
  AB: 'M214 553l-42-10v-4l-3-4l1-3h-2l3-6l-1-11h-2l-2-8l-3-3l-3-13h-3l-1-7l-4-3l2-2l-2-3l-3 1l1-7l-2-2v-4l-8-9l1-2l1 1l-1-5l36-91l42 15l34 9z',
  BC: 'M177 358l-36 91l1 5l-1-1l-1 2l8 9v4l2 2l-1 7l3-1l2 3l-2 2l4 3l1 7h3l3 13l3 3l2 8h2l1 11l-3 6h2l-1 3l3 4v4l-78-28l-8-4l-2-3l-2 1l1-5h4l-2 1l-2-2l3-4l-5 2l-4-6l2-1v3h3l-2-3l3-6l-5 5l-3-1l-2-4v-9l4-2l1-3l-6 4l-2-2l1-2l-3 2l-6-4v-2l6 2l-6-3l2-1l-1-2l2-3l-1 2l-6-1l-3-6l1-4l5-3l7 2l-6-3l-5 2l1-5l4-6h6l2 7l-1-8l5-3l-12 3l-6 6l1-7l7-3l-5 1l6-7h-3l1-7l-3-4l2-4h3l-2 2l2 4h3l2 4l-1-4l-4-2l2-5l2 1l-1-2h-4l-9 5v-6l-2-3l5-5h5l-4-1l-1-5l2-3l13-7l-1-3l-6 6l7-11l1-4l-2-1l-4-11l-3-2l3-7l-2-2l2-1l2-22l-3-18l2-8l-8-3l-6 5l-4-2l-4 1l2-4l-1-18l42 31l46 26l14 6zM38 391l3 2l-1 4l-5 1l3 1l3-4h5l-4 4l-6 7l-5-2l-1-3l3 2l-2-5l2-8l2-2zM52 418l-1-9l3 5v3zM61 427l-6 9l3-7l-1 1l-1-2v-4l4-4l2 3zM37 408l-1 4l-3-1l2 5l-2 1l1 8l-2-2l-2-11v-3h2l-2-4zM55 466l14 13v14l7 11v13h-3l-9-9l-3-6l4-1l2-3l-1 2l-7-1l-2-4h2l-2-3l1-2l-2-1l-4-2l1-3l5 1l-4-3v-3l-4-2l1-4l-1 1l-5-4l3-5l3 3l2-2l-3-2l-3 1l-1-6l2-1l3 2zM70 483l-1 1l1-5l2-1v4z',
  MB: 'M424 440l-34 47l-19 21v56v6l-66-3l4-114l6-62l14 2l43 1l-1 14l6 6l-1 6l2-7h8v4l7 17l-3 8l16-7z',
  NB: 'M713 529l-2 4h-4l2 1l-1 4l-5 9l-3 3h-3v-2l-1 6l-5 4l-5-1v2l-3-1l-3-7l-1 2l-3-1l-9-20l-6-2l-6 6l-2-1l5-7l-3-6l6-4l5 1l5-6l2-2h9l2 2l5-6h4l-1 13l5-2v3l7 6l10-1z',
  NL: 'M729 414l-5-7l-23 16l-33 19l1-1l-3-3l-4-1v-3l4-3l-6-5l-2 6l6 9v6l2 1l-2 4l-2-4l-6-2l-4 1l-2 4l-6-2v3l-5-12h-2v6l-3 1l-3-10l-4-2l-2 1l-6-5l1-5l-3-4h3v-3l-5-3v-2l8 2l-5-8l8 3l3-1l2 2l11-6h5v-14l-1-2l-7-2v-3l-4 1l-1-3l-1 1l-2-2l1-3l-3-1l-4-17l-2 2l-7-4l2-7h-3v-2l3-3l-3-1l-2 3h-7l4-3h-2l-2-6l-2 2l-2-1l-1-6l-3-1v-4l3 1l-2 3l3-2l3 4l1-2l4 3l-1 3h6l-3 4l1 1l4-4l2 3l2-1l2 2l-2 8l4-6h2l-2 9l4-5l4 2l3-1l2 5l-3 3l5-2l1 3h7l2 5l-5 3l-4-1l1 2h6l-1 2l5-1l-1 3l3-2l2 2l-1 2h4l1-3l4 2l1-2l1 3l3 1v8l1-4l4-4h3v7l1-8l2-1l8 3l2-4h7l1 5l-4 3l-1 7l-10 14h4l-1 4l2-1v-4l10-18l-3 2v-3l7-3l5 3l-1 5l3 1v-5l4-4l2 2l4-1l4 2l1 4l4 4l-3 4l6-2l1 1l-3 2h5l-1 9zM742 403v4l-3 3h4l1 2l1 15l4 10v-11l2 2l5-4l-2 9l2-3v4l6-4l2 1l-1-3l3 7l3-12l3 3l-1-2l3-3l5-1l2 2v5l-2 4l3-3v3l2-2v7l6-11l2 5l-3 9l3-2v5h3v-7l2-4l2 8l3 2v-7l3 2l3 9l2 7h-3l-1 3l-5-7l-1 8h-2l-2-9l-3-3l-5-1l2 9l-1-3l-2 5l1 9l-4 4h-3v-3l3-3l1-12l-5 4l1 4l-6 3l1-2l-2-4l-7 11l-13 7l-1-1l-6 7h-2l-3-2v-3l4-12l-8 5l1-6v2h2l-1-9l4-1h-2v-3l-2 1l-2-3l3-3l-3-2l-3-13l1-3l-2-1v-14l3-5h3z',
  NS: 'M711 533l2-4l10-1l5-3l1 2l6-8l3 2l5-2l2 1l-1 3l5-2l-11 16l-8 8h-2l1 3h-5v3h-2l2 3l-4 14l-2 1v4l-3 1l-4-3l-1 2l-2-1l-3-3v-9l-2 2l5-7l-2 2l5-11l4-4l-1-1h2v2h4l-2-3l7-6l-16 9zM742 513l3-2l-2 2h2v3l3-3v-5l-2 2l1-7l2 1l4-2v3h2l-2 3l-4 8l-5 3l-3-1l-4-7v-12l2-5l4 3l3 9z',
  NT: 'M147 183l4 6l1-2l-2-4l3 1l-1-2l3-2h5l2 2l2-3l1 4l-4 2l2 1h6l2-2l2 2v-2l1 2h7l4-2l3 3l2-1l-1 3l-22 1l-6 3v2l1-1l2 2h2v-4h7l1-2l2 2l-1 1l2-1l-1 4l8-5h8l-3 4l10-4v-5l2-1l1 22l2 2l2-1v-3l6-3l-1-2h3l-2 5l1 3l-4 3l5 2l6-5l6 3l5 10l7 4l3 6l8 5v-2h3l7 10v4l-5-1l-3 4h-2l5 5l11 4h10l5-2l1 5l4 1v5l2-3l3 6v3h-4l6 12l-2-10l4 2v-3l-3-11l2-4l9-2l4-3v-3l-4 1l-1 3l-6-1l-1 2h-4l-1-4l3-3l13-3l3 3l1 8l3 1l1 4l6-1l3 5l6 3l9-2l8 3l3-2l-2-2l1-2l7 8l2-4l-3-2l-4 1l-2-7l5-1l-1-2l4 1l2 3h3l-2 4l5-3l-3 11l1 4l3-1l2 6l-6-2v2l4 5l-2-5l4 1l1-4l-2-9l1-5h3l8-9l-2-6l-1 3h-4l3-5l-1-3l4-2l-1 3l2-2l-1-2l-1-1l-2 2l-3-4l-1 2l-7-4l-3-7l2-5h2l-3-4v-7l2-2l3 1v-3l-2-1l6-7l1 3l4 1l4 6v8l4 3l1 5l3 1v2l-4-1l-1 2h3v2l-4 5l2-1l3 3l2-2h2l-1 2l5-1l-1 3l-3 1l5 6v7l2 3l4-16l1-1l6 5l3 7v4h-2v-2l-1 1l1 6l7 11l4-4l3-23h4l-2-1l1-4l-4-3l-2-8l16-1l2 2l-2 1l4 2v2l5-1l-2 6l3-1l1 3l-2 4l-4 1l3 5l1-1l1 5l6 4v7l-10 14l-5-6h-2l1-1l-2-2l-3 1v2l2-2l4 4l4 6h-4l-1 2l-5-2l-2-3l-7 1v3l5 2v3l-7 12h-4l-11-8l-12 1l2 2v-2l7 1l8 7l13 1l-5 16l-4 4l-4-2l1 3l-5-3l-2 1l2 2h-2l1 3l-5 4l-13-3l-8-5l2 5v-2h2l7 3l-2 3l4-3l9 5v6l-4 3l-8 1l4 3l-5 2l-1 2l2 3l-5-3l2 1l-1 4l-4 2l3 2l-5 5l-4 15l-2 1v8l-43-1l-14-2l-31-3l-31-6l-34-9l-42-15l-27-12l-1-12l2-4h-7l-5-3l1-1l-3 1l-3-2v-5l3-6l-3-2l-1-12l-4-2l1-5h2v-15l4-2v-3h-2l2-1l-2-4l1-9l-4-1l2-2l-3-7l4-2l-1-4l7-3l-1-4l3-1l-1-2l-3 1l1-2l-4-1l3-4l-1-2l3-2l2-8l-11-8zM221 171l10-11h2v-4l9-7v-10l15 3l6 10v2l3-3l4 1l6 15l-21 7l-4 5h-3l-8 10l-4-2l-8 3l-1-11zM261 116l4-3l3 1l2-3l12-7l8 2l-1-2l3-1l2 5l-4 2l1 4h-2v4h-4l-1 3l-3 1l-1-3l2-4l1-2l-4 4l-1-1v3l-3 3l-1-4l-2 3l1 2l-3 2h-2l1-6l-2 2l-3-2l-2 1l-1-2l2-2zM271 129l8-5l1 1l-7 7zM251 187l1-3l5-3l2-5l19-6l2 1v4l-5 7h5l1-3l4-1l6 6l-5 5l4-1v2l2-3l4-1l-2-5h4l4 8v14l2 2v-2l3-1l-1-22h2v-3l3 4l2-1l5 6l2 20l-1 10l2 6l4 4l1-2l6 8h3l1 6l-1 2l-2-1v-2l-1 2l-4-2l-2 4l-5-2l2 7l4-4l2 1l1 5l-4 4l-12-1l-3-2l1-2l-7-3v-4h-2l-4 6h-8l-5 3l-21-2l-2-5v-9l-6-1l-7-5v-11l4-1l13 2l7 4h6l-9-9h-6l-14-5l-2-7l14-3l4 1l-2-2l-12-1l-1-2l4-2l-4-1l-2-2zM276 137l2-3l4 2l4-1l1-2l-5 1l-3-2l2-2l8 1l-6-2v-2l4-2l4 2l-3-2v-3l5-1l1 6l5 1l3 12l8 3l1-3l-3-5l3-1v-2l-3-4l7-6v13h2v2l-2 2l4-1v3l2-5l4 2v5l-4 8l-6 2l-5-1v-2l-8 2l-6 4h-6l-5-6l8-3l5 1l3-3h-11l1-6l-7 6v-3l-3 2l-1-4zM299 98l2-1l1 3l1 2l-3 1zM306 94l11-4l2 6l-2 2l-4-3l-2 2zM304 103v-2l4-1l9 1l-5 3l2 2l-1 4l-8 1l-2-3zM313 176l2-3h7l2 5l-2 5l-4 3zM328 109l2 1l2 8l-1 2l-2-2zM333 87l1-3h5l3 4v4v-2l3-1l2 2l-1 3l4 1l2 15h-4l-2-5l-3-3h-3v-2l-4 2l-2-1l-1-4h5l-1-2l2-1l-3-1l2-2l-1-1l-3 2l1-4zM326 151l2-4l3 1v2l-1 3h-3zM330 128l2-1l2 3l2 2l-5 1zM330 136l5-3l2 1l1 7l-5 1l2-2h-3zM335 145l3-4l5 2l-3-4v-7h2l6 9l-1-4h2l-3-1l1-2l-3-3l4-2l4 3l-1-3h2l3 3l1 5l-2 7l2 1v4h-2l1 5l-2-1v3h-8l-2-2l1-3l-2-2l7-4h-9l-5 2zM331 190l2-4h2l3 6l4-1l1-5l-2-1l1-2l3 1l-2-2l-3 1l-3-4l4-1l1 2l-2-5h5l-1-2l4 3l9-2l1 4l-3 2l1 1l1 1l-6 5v2l5-1l1 6l3-1l-1 14l-4 3l-4-1v-3l-1 9l-4-1l-6-14l-5-2zM340 109l3-1l2 2l-4 2zM326 255l2-2l2 1l-1 3zM336 254l1-4l2 3l-1 2zM351 74l1-2l2 1v5zM342 251l7-5l-1-4l3 2v-6h2l2 4l1-1l5 5l2 7h3l1 2l-6 5l-7-1l-5-5l-2 1l-1-3l-1 2zM347 174l6-4l2 1l-2 3zM355 95l2-1l4 2l1 3l4 1v8l-4 1l-3 2l-2-4l2-2l-3-1zM358 149l3-3l2 1l-3 3zM359 128h2l-2-3l3-2l9 2l2 2l-1 6l2-3l6-2l3 4h-3l9 2l-5 3l-4-1l9 6l-1 4l3 1v-3l6 2v-2l6 3l-1-2l6-3l2-4h15v3h4l-2 7h4l-4 2l2 1v4l-6 3l-6-1v-3l-3-1l2 3l-4 4l-3-2v2l-2-1l-1 2l-4-1v2h-8v-5l-4 5l-6-2v-2l-1 3h-2l-4-9l1-10l-4-8l-3 2h-6l-3-4l2-1zM360 72l6 2l1-3l-3 1l-3-2l3-2l-2-5l6 2l-4-4v-3l6-2l-3-4l5 1l5 11l4 1v4l2 2h2l-2-5l3 1l-1 5h3l1 2l-1 6l3-2l2 3v-3l3 5l-4 5l-3 7l-1-6l-1 1v5l2 2l-1 1l-2-2l1 7l-5-6l2 7l-3-3v3h-3l-5-3v-2l3-1l-5-1l-1-2h2l-4-3l9-8l-3 1l-2-2l-3 3l-1-2l-3 2l-2-4l4-3l-4 1zM360 156l2-6l6-4l4 4l1 8v3l-5 1zM362 114l2-3l8 1l-1 4h-9zM363 244v-2h2l1 4h-2v-3l-1 3zM364 178l1-2l3 2l-2-6l9-3l4 3l5-1l4 2l-3 7l-4 12h-10l3 3l-2 9h-6zM373 47l1-3l7-6l2 2l5-1l-4-3l3-5l6 6l1-3l8 4l-9-6v-5h3l-2-3l5 1l1-1l-4-3l5-1l5 5l1-1l-6-6l6-2l5 4l-3-3v-3l2-1l3 2l-2-1l3-3h8l-2 6l5-5l-1-2h4l3 5l1-2h3l2 2l-2 12l-4 4l-2 7l7-7l-3 23l-4-2l3 4l-4 3h4v6l-2 2l-7-1l5 2v3l-5 3h-5l5 3l4-1v3l-12 3l3 2l4-3l8 4l-2 3l-4 1l5 2v6l-7 3l2 8l-3 3l-6 1l-3-2l1 3l-2 1l10-1l1 4h3l1-2l2 5l-6 9l-3 1l-2-5l-2 1l-4-3l2 4l-6 1l-2-3l1 5l-3 2l-5-4l-1 3h-3l-1-3l1 4h-4l-1-6l1 6l-4-1l-1-6l10-7l-5-4l-1-5l4-2l5 6l4 1l3-1l2-6l-1-4l-2 8l-5 1l-2-6l2-5h2l-3-1v-4l-2 7l-2 1l1-5l-2 4h-3l-1-4l3-7l3-2l7 1l4-4h-9l3-1l-7-9h-3l-2-9l8-1l7 8h5h-2l-8-10l14-12h-6l3-9l-5 6v7l-6 4v-3l-3 1l-1 4h-7v-4l7-7l-6 3l-3 7h-3l-3-4l5-1l5-6l-11 6l-1-3l2-1l-2-1l3-4h2l-2-1l-5 4l2-4zM379 115l2-3l4 4l-2 3l-3-1zM383 127l2-2l1 4v2h-2zM392 204v-9l4-15l4-6l5-3h6l1 2l-3 4l-3 12l3 4v5l3 6l6 5v2l-7 6l4-4h4l1 2l-1-10h-4l-3-4l2-5l6 2l-4-3l1-2h-4l-2-4l1-4l6 1l-7-3l4-7h3l-1-1l3-4l7-1l9 13l-3 8l3-3v9l3-6l1 1l-1-5l2 2l1-2l4 7h2l-3-3v-4l6 1l-6-3l3-5h12l3 4l-2 9l1-5l3-3l3 1v3l-4 3h3l1 7v-8h2v-2l1 6l1-4l4 4l-2-4l1-2l6-1l5 3v3l-3 1l-1 6l7-8l2 5l-4 7h2v-3l3 7l-1-9l3-5l10 1v3l-5 8l4-5h2l1 4l1-7l5 2l3 5h-4l-5 7l4-3l3 1l3-2l5 1l1 2l-10 3l-2 4l3-3h4l1 4l-8 3l7-1l3 2l7-2l-1 3l2 3h2v-5l3 7v-5l1 2l3-1l2 3l-2-2l3-4v4l3-2l5 2l-1 1l2 2l-4 2h4l2-4l4 1v7l6-5v-3l8 3v2l-5 1h4l2 2l-1 2h-5l2 3h4l-3 3l2 1v5l-3 1l-3-2l6 8l1 5h-6l-2-4l1 5l-2-1l-8-6v-4l1-6l-1 5l-4 3l-1-3l-2 2l-8-4l-2 1l3 4l-5-1l2 3l5 1v2h-10l4 1l1 3h3v3l4-2l2 4l7 5l-1-2h4l1 2l1-3l5 2l-1 2l3-1l1 3l-3 1l5 3l3-2v2l1-1l3 3l-1 1l4 5l-1 1l-7-5l4 6l5 3l-3 2l3 4l-11-3l1 2h-2l-3-3l1 3l-11-6l2 4l-7-2l-2 2l8 5l14 3l7 4l2 4l-2 2l-9-1l-13 2l-5-4l-6 2l-6-1v-2l-2 2l-6-4l3-4l-4-1l-2 2l-1-3l-2 2l-2-3l-7-3v-4l-4 2v2l-7-4l-1 1l3 3l-1 2h-4l-1 3l-6 4h-7l-4-3l-1-5l4-4l-1-5h10l5 5l-1-4l-4-2l8-3l2-4h3l-3-5l-6-3l4-7v-4l2-1l-1-5l2-5l-12-12v-2l-3 2l-1-5h-2l1 2l-2 1l-4-3l-1-4l-1 3h-2l-5 6l-1-6h3l1-4l-6-2l-1-2l2-1l-2-1l-2 3v-3h-4l-3-6l-3 1l-5-4l-1 3l4 3l-2 5h-13l6 4l-5-2l-2 2l-19-1l-1 2l-4-1l-1-5l-7 4l-6-3l-4-9h12l-4-3l-10-2zM424 332l1-5l4-3l-2-7v-18l2-4l3 1v5l3 4l2-4l3 3l16 6l4 6l-1 4l7-3l5 4l-5 6l-9-2l-1-3l-5-1l-1-2l-3 3l1 2l-4 5l-2 7l-3 2h-2l-3-8l-8 3zM416 262l1-3l2 1v5l-1 3l-2-2zM432 294l1-1l2 2l1 4l-4-3zM436 291h3l2 4h4l-1 2l-1-1h-4zM450 347l3-8l7-3l3 2l-6 11l-5 2zM496 490l1-3l7-2l5 5v2zM430 169l2-2h14l9 9l-11 3l-4 3l-3-1l-2-5l-4-2zM445 231l3-3h5l-4 3l1 2zM478 348l-1-3l2-4l3-1l2 4l-1 9l-5-2zM504 441l2-11l1 6v-8l3 2l1 9l-2-5v5l-3 3l1-6zM456 241l2-8l2-1l-1 8l-2 2zM484 323l2-2h4l1 2l1 2l-2 1zM465 232l1-3l3 1l-1 4zM473 256v-7l2-4l8-1l1 4l2 9l-2 2l-7 3zM479 240l2-3l2 3v2zM486 246l7-2l1 2l-3 3h-3zM536 314h6l2 2l-3 1zM572 343v-5h2l1 3l-2 3zM583 314l4-3l2 3v2z',
  ON: 'M371 564v-56l19-21l34-47l4 4l4 1l6 7l15 3l7 4l-1 5l2-4l9-2l10-1l6 2l2 3v10l3 2l2 5l1 12l9 8l-2 3l2-1l5 2l7 5l2 5l-3 4l3-4h6l5 4l14 54l4 7l9 8h13l9 4l2-2l5 4h7l11-8h5l3 5l-3 5l-5 3l-10 15l-6 5l-1-1l2-1l-8 3l6-2v2l2-2l-1 3h2l-3 2l-6-2l-15 8l-5 5l-2 6l6 1l3-3v4l3 1l-2 3l-1-1l-12 5l-2 4h5l-15 1l-5 5v3l-7 4v3h-8l1-5l6-1v-3h-3l1-9l7-6l-3-12l1-6l2-1v-7l-7-6l5-1l1 4h4l-1 4l2-1l1 2l2-2l8 2v-4l-2-1h5v-2l-1 1l-5-4l1-1h-2l1-3h-5v-2l-6-5l-9 2l-1-3l-1 2l-7-1l-8 2h-10l-3-1v-3l-4 2v-4h-2l2-3l-5-1l1-6l-5-3l1-6l-8 2l-4-1l-5-9l-5-3l-7 2l-9-3l-1 3l2 3l-4 2v2l-1-1l3-4l-2-2l-2 8l-2 1l1-4l-3 2l-4 8h-13l-2-2l-8 3l-6-4l-3 1l-6-5l-9 2l-9-3l-2-9zM528 516l-3-2l1-7zM511 606h-3v-2l4-1v2l4 1l-1-2l3-2l2 2l2-3l2 4l1-3l1 2l1-1l-2 5h-2l2-3l-2 3z',
  PE: 'M711 521h1v-2l6-1l5-3l4-4h2l-1 4l-2 2l2 4l-6 1l1-1l-3-2h1v-1l-2 3v1l1-1v1l-6 1l-2-1h1l-1-1l-3 2l-1-2h-4l1-8l1 5l4 1v2z',
  QC: 'M671 513l-5 6l-5-1l-6 4l3 6l-5 7l-3-2l-1 3l-2 20l2 9l-2 9l-2-1l-3 2v6l-35 13l10-11l1-11l4-4l3-8l9-7l6-8l4-18l10-19l13-15l6-4l7-2l8 1l1 1l-3 1l4 1l1 5l-3 3l-1 5l-3 3h-7v2zM598 330v4l3 1l1 6l2 1l2-2l2 6h2l-4 3h7l2-3l3 1l-3 3v2h3l-2 7l7 4l2-2l4 17l3 1l-1 3l2 2l1-1l1 3l4-1v3l7 2l1 2v14h-5l-11 6l-2-2l-3 1l-8-3l5 8l-8-2v2l5 3v3h-3l3 4l-1 5l6 5l2-1l4 2l3 10l3-1v-6h2l5 12v-3l6 2l2-4l4-1l6 2l2 4l2-4l-2-1v-6l-6-9l2-6l6 5l-4 3v3l4 1l3 3l-1 1l33-19l23-16l5 7l-10 10l-4 23l-11 7l-3 4l-2-1l-5 2l-37 21l-2 6v11l-8 6l1 2l-3 3l-4 16l-16 2l13-1l2 1l1 5l-4 14l-4 7l-14 16l-6 14l-5 2h4l1 2l-3 3l-3-5h-5l-11 8h-7l-5-4l-2 2l-9-4h-13l-9-8l-4-7l-14-54l3 2l-3-3l-2-9l2-2l5 6l1-5l-4-3l3-10l-5-5v-3l-4-5l-3-7l1-3l-11-11l15-14l5-13v-9l-8-17l-19-12l3-10l-1-6l4 1l-2-2v-5h-2l-3-5l1-3h-2v-4l-4 2l1-13l-4-2l-3-9l4-5l12 1l1 2l2-3l6 1l-1-1l5-6l8 3l2-1l1 4l4-1l2 2l-1 2l2-3l2 1l-1 3l5 3l10-2l2 2l2-2l-1-2h2l1 9l3 5l-7 4l8-1l3 7l4 1l1 7l-3-1l-1 4h3l4-6l3-1l6 4l1 7l-3 5l4-5l-1-7l3 1v4v-5l4 5l-1-3l5-8v-5h2l3 4l-3-5v-3l3-3h-3l1-4l-2-1l4-1l-4-1l-2-3l3-1l-3-8l1-2zM709 473l-10 4l-9 1l-2-2h-9l-1-1l2-2l10-3h17l3 1zM617 582l-4 1l3-5z',
  SK: 'M214 553l39-171l31 6l31 3l-6 62l-4 114l-54-6z',
  YT: 'M150 346l-14-6l-46-26l-42-31l3-4l-7-3l-5-6l96-113l6 8l1 9l5 9l-16 24l11 8l-2 8l-3 2l1 2l-3 4l4 1l-1 2l3-1l1 2l-3 1l1 4l-7 3l1 4l-4 2l3 7l-2 2l4 1l-1 9l2 4l-2 1h2v3l-4 2v15h-2l-1 5l4 2l1 12l3 2l-3 6v5l3 2l3-1l-1 1l5 3h7l-2 4z',
};
