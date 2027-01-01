// The head of a page settles as the page scrolls: its picture shrinks into the top right corner, and its number rises to
// the name's line until the two read as one phrase, where they stay. One number drives all of it: how far the page has
// scrolled, 0 at rest to 1 settled. The rule is in 04_kanso-design/apps.md. One copy in each app, kept the same.
//
//   <header class="stl">                 sticks to the top, one line high; the room it takes at rest is its margin
//     <div class="stl-in">               laid out as it is at rest; only transforms and opacity change
//       .stl-back  ‹ and .stl-to, the place it goes to     .stl-name     .stl-sub
//       .stl-num                         .stl-cap, its caption     .stl-short, the caption beside the settled number
//       .stl-pic                         the picture, which ends at 36px. The same picture all the way: nothing takes its place.
//                                        It hears `scaled` each time its size changes, so a canvas in it can be drawn anew
//     <i class="stl-line">               the stroke under the settled line
//   A page that scrolls, but not far enough to settle, gets the room it lacks at its end: --room, a ::after in page.css.
//   data-keep on the header: room, in px, for a control that stays in the top right corner
const LINE = 56, MINI = 36, SIZES = [28, 24, 20];
const BASE = .341;                                       // DM Mono: from the middle of a line down to its baseline, in ems
const clamp = x => Math.max(0, Math.min(1, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), part = (p, a, b) => clamp((p - a) / (b - a));

export function settle(head) {
  const box = head.querySelector('.stl-in'), $ = k => box.querySelector('.stl-' + k);
  let pg = head.parentElement; while (pg && !/auto|scroll/.test(getComputedStyle(pg).overflowY)) pg = pg.parentElement;
  const wide = matchMedia('(min-width:1024px)'), quiet = matchMedia('(prefers-reduced-motion: reduce)');
  let M = null, raf = 0;

  const all = () => ['back', 'to', 'name', 'sub', 'num', 'cap', 'short', 'pic'].map(k => [k, $(k)]).filter(x => x[1]);
  const clear = () => { all().forEach(([, e]) => { e.style.transform = ''; e.style.opacity = ''; e.style.visibility = ''; }); head.style.cssText = ''; delete head.dataset.at; head.style.setProperty('--line', 0); };
  const at = e => { const r = e.getBoundingClientRect(), o = box.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, fs: parseFloat(getComputedStyle(e).fontSize) }; };

  function measure() {
    clear(); M = null; given = 0; pg?.style.removeProperty('--room');
    if (!pg || wide.matches) return;
    const E = Object.fromEntries(all()), top = parseFloat(getComputedStyle(box).paddingTop) || 0, safe = Math.max(0, top - 52), H = box.offsetHeight, W = box.clientWidth, edge = (parseFloat(getComputedStyle(box).paddingRight) || 0) + (+head.dataset.keep || 0);
    const R = Object.fromEntries(Object.entries(E).map(([k, e]) => [k, at(e)]));
    const mid = safe + LINE / 2, x0 = R.back ? R.back.x + 20 : R.name.x, room = W - edge - x0 - (E.pic ? MINI + 16 : 0);
    // the largest size at which name, number and short caption fit on the line
    const need = s => R.name.w * s / R.name.fs + (R.num ? 12 + R.num.w * s / R.num.fs : 0) + (R.short ? 8 + R.short.w : 0);
    const s = SIZES.find(s => need(s) <= room) ?? SIZES.at(-1);
    // where on the way up the number reaches the name's line: by then it has to stand beside the name
    const b0 = r => r.y + r.h / 2 + BASE * r.fs, base = mid + BASE * s; let meet = 1;
    if (R.num) for (meet = 0; meet < 1; meet += .01) if (mix(b0(R.num), base, meet) - .74 * mix(R.num.fs, s, meet) < mix(b0(R.name), base, meet) + .28 * mix(R.name.fs, s, meet)) break;
    M = { E, R, H, mid, x0, s, safe, edge, W, meet: Math.max(.12, Math.min(1, meet)), run: H - safe - LINE };
    head.style.height = safe + LINE + 'px'; head.style.marginBottom = M.run + 'px';
    fill(); draw();
  }
  // the room a page lacks, counted without what was given before
  let given = 0;
  function fill() {
    if (!M) return;
    const over = pg.scrollHeight - pg.clientHeight - given, need = over > 0 && over < M.run ? Math.ceil(M.run - over) : 0;
    if (need !== given) pg.style.setProperty('--room', (given = need) + 'px');
  }
  // put text e, whose baseline is its own middle plus BASE ems, at x, with its baseline on y, at k times its size
  const set = (e, r, x, base, k) => { e.style.transform = `translate(${x - r.x}px,${base - r.y - (r.h / 2 + BASE * r.fs) * k}px) scale(${k})`; };
  const seen = (e, o) => { e.style.opacity = o; e.style.visibility = o < .01 ? 'hidden' : 'visible'; };

  function draw() {
    raf = 0; if (!M) return;
    const { E, R, mid, x0, s, run, W, edge } = M, y = Math.max(0, pg.scrollTop), rest = quiet.matches, p = rest ? (y >= run ? 1 : 0) : clamp(y / run);
    const lift = rest && !p ? -y : 0, base = mid + BASE * s, b0 = r => r.y + r.h / 2 + BASE * r.fs;
    head.dataset.at = p === 1 ? 'settled' : p ? 'moving' : 'rest'; head.style.setProperty('--line', part(p, .9, 1));
    const over = ease(part(p, M.meet * .3, M.meet));                      // across in time, so the number never crosses the name
    const up = (r, to) => mix(b0(r), to, p) + lift;
    const kn = mix(1, s / R.name.fs, p), xn = mix(R.name.x, x0, ease(part(p, 0, .6))); set(E.name, R.name, xn, up(R.name, base), kn);
    if (E.back) { E.back.style.transform = `translateY(${mix(0, mid - R.back.y - R.back.h / 2, p) + lift}px)`; if (E.to) seen(E.to, 1 - part(p, 0, .3)); }
    if (E.sub) { E.sub.style.transform = `translateY(${up(R.name, base) - b0(R.name)}px)`;   // with the name, so the name never runs over it
      seen(E.sub, 1 - part(p, 0, .25)); }
    const nx = x0 + R.name.w * s / R.name.fs + 12, by = Math.max(nx, xn + R.name.w * kn + 12);          // beside the name as it is now
    let sx = nx, sy = base;                                                // the short caption goes with the number
    if (E.num) { const k = mix(1, s / R.num.fs, p), x = mix(R.num.x, by, over); set(E.num, R.num, x, sy = up(R.num, base), k); sx = x + R.num.w * k + 8; }
    if (E.cap) { E.cap.style.transform = `translateY(${E.num ? up(R.num, base) - b0(R.num) : -y}px)`; seen(E.cap, 1 - part(p, .1, .45)); }
    if (E.short) { set(E.short, R.short, sx, sy, 1); seen(E.short, part(p, .85, 1)); }
    // the picture keeps to the right edge all the way
    if (E.pic) { const r = R.pic, k = mix(1, MINI / Math.max(r.w, r.h), p), end = W - edge - (MINI - r.w * MINI / Math.max(r.w, r.h)) / 2;
      E.pic.style.transform = `translate(${mix(r.x + r.w, end, p) - r.w * k - r.x}px,${mix(r.y + r.h / 2, mid, p) - r.h * k / 2 - r.y + lift}px) scale(${k})`;
      E.pic.style.pointerEvents = p > .3 ? 'none' : ''; E.pic.dispatchEvent(new Event('scaled')); }
  }
  const ask = () => { raf ||= requestAnimationFrame(draw); };
  const ro = new ResizeObserver(() => { if (!M || box.offsetHeight !== M.H || box.clientWidth !== M.W) measure(); }); ro.observe(box);
  const fo = new ResizeObserver(() => { fill(); ask(); }); if (pg) { fo.observe(pg); for (const e of pg.children) if (!e.contains(head)) fo.observe(e); }
  const mo = new MutationObserver(measure); mo.observe(box, { childList: true, subtree: true, characterData: true, attributes: false });
  pg?.addEventListener('scroll', ask, { passive: true }); wide.addEventListener('change', measure); quiet.addEventListener('change', measure);
  document.fonts?.ready.then(measure); measure();
  return () => { cancelAnimationFrame(raf); ro.disconnect(); fo.disconnect(); mo.disconnect(); pg?.removeEventListener('scroll', ask); wide.removeEventListener('change', measure); quiet.removeEventListener('change', measure); };
}
