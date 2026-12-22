/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';
import {Languages, Moon, Sun} from 'lucide-react';

const MODELS =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261102_042056_1a704ff7-b0e5-4a9f-bbda-62392b819fb6.png&w=3840&q=85';
const PIECES =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261102_042057_080e85b0-b4aa-4072-8eb9-2304c7baf42b.png&w=2400&q=85';

// each model's box on the 960 x 540 sheet: x0, x1
const LOOKS: readonly [number, number][] = [
  [12, 176],
  [178, 330],
  [331, 470],
  [476, 633],
  [634, 767],
  [767, 956],
];
const Y0 = 48;
const Y1 = 496;
const FIRST = 15;

// each piece's box on the 960 x 720 sheet: x0, x1, y0, y1, name, price
const ITEMS: readonly [number, number, number, number, string, string][] = [
  [26, 224, 28, 214, 'Feather Jacket', '$2,900'],
  [304, 412, 22, 236, 'Satin Wide Leg Trousers', '$1,450'],
  [530, 666, 12, 242, 'Pleated Dress', '$2,200'],
  [752, 922, 100, 146, 'Gold Waist Belt', '$420'],
  [70, 176, 246, 466, 'Satin Trench Dress', '$2,350'],
  [294, 422, 294, 432, 'Top Handle Bag', '$980'],
  [508, 688, 240, 452, 'Billow Sleeve Blouse', '$860'],
  [780, 890, 252, 466, 'Tie Waist Trousers', '$740'],
  [64, 178, 484, 698, 'Powder Long Coat', '$1,980'],
  [316, 396, 482, 698, 'Ivory Straight Trousers', '$690'],
  [530, 672, 508, 682, 'Sculpted Ruffle Top', '$1,120'],
  [754, 916, 484, 700, 'Pleated Maxi Skirt', '$1,340'],
];

// depth stops from d = -1 (leaving past the rail) to d = 5 (arriving out of the haze)
const KX = [1.2, 0.744, 0.496, 0.346, 0.235, 0.15, 0.085];
const KF = [1.14, 0.89, 0.777, 0.704, 0.651, 0.616, 0.59];
const KH = [1.18, 0.832, 0.574, 0.436, 0.334, 0.258, 0.19];
const KB = [0, 0, 1.5, 4, 8, 12, 17];
const KO = [1, 1, 1, 1, 0.86, 0.5, 0];

const N = LOOKS.length;
const ARABIC_ITEM_NAMES: Record<string, string> = {
  'Feather Jacket': 'جاكيت ريش',
  'Satin Wide Leg Trousers': 'بنطال ساتان واسع',
  'Pleated Dress': 'فستان بكسرات',
  'Gold Waist Belt': 'حزام خصر ذهبي',
  'Satin Trench Dress': 'فستان ترنش ساتان',
  'Top Handle Bag': 'حقيبة بمقبض علوي',
  'Billow Sleeve Blouse': 'بلوزة بأكمام واسعة',
  'Tie Waist Trousers': 'بنطال برباط خصر',
  'Powder Long Coat': 'معطف طويل بلون باودر',
  'Ivory Straight Trousers': 'بنطال مستقيم عاجي',
  'Sculpted Ruffle Top': 'بلوزة بكشكشة منحوتة',
  'Pleated Maxi Skirt': 'تنورة ماكسي بكسرات',
};
const translateItem = (name: string, language: 'en' | 'ar') =>
  language === 'ar' ? ARABIC_ITEM_NAMES[name] ?? name : name;

const ROLL_NUMBERS = Array.from({length: N + 1}, (_, i) => FIRST + (i % N));

const wrap = (x: number, n: number) => ((x % n) + n) % n;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

interface CropImageProps {
  href: string;
  x0: number;
  y0: number;
  w: number;
  h: number;
  sheetW: number;
  sheetH: number;
}

function CropImage({href, x0, y0, w, h, sheetW, sheetH}: CropImageProps) {
  const vb = `${x0} ${y0} ${w} ${h}`;
  return (
    <svg viewBox={vb} aria-hidden="true">
      <svg x={x0} y={y0} width={w} height={h} viewBox={vb}>
        <image href={href} width={sheetW} height={sheetH} />
      </svg>
    </svg>
  );
}

export default function App() {
  const stageRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLSpanElement>(null);
  const modelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);

  const [cart, setCart] = useState(0);
  const [saved, setSaved] = useState<Record<number, boolean>>({});
  const [ready, setReady] = useState(false);
  const [language, setLanguage] = useState<'en' | 'ar'>(() =>
    window.localStorage.getItem('clothes-language') === 'ar' ? 'ar' : 'en',
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    window.localStorage.getItem('clothes-theme') === 'dark' ? 'dark' : 'light',
  );

  const copy = language === 'ar'
    ? {
        sections: 'الأقسام',
        runway: 'منصة العرض',
        maison: 'الدار',
        lookbook: 'كتالوج الإطلالات',
        shop: 'تسوق',
        login: 'تسجيل الدخول',
        search: 'بحث',
        saved: 'المفضلة',
        bag: 'الحقيبة',
        cart: 'السلة',
        departments: 'التصنيفات',
        collections: 'المجموعات',
        clothing: 'الملابس',
        beauty: 'الجمال',
        accessories: 'الإكسسوارات',
        ourWorld: 'عالمنا',
        season: 'ربيع وصيف 2027',
        intro: 'رحلة بين النعومة والقوة. مجموعة الموسم الجديد من Maison Vell تجمع بين الخامات الرقيقة والتصاميم العصرية، لتمنحك إطلالة أكثر جمالًا.',
        look: 'إطلالة',
        shopLook: 'تسوق الإطلالة',
        stageLabel: 'إطلالات منصة العرض. اسحب أو مرّر أو استخدم الأسهم لتغيير الإطلالة.',
        pieces: 'قطع هذه الإطلالة',
        save: 'حفظ',
        add: 'إضافة',
        darkMode: 'تفعيل الوضع الليلي',
        lightMode: 'تفعيل الوضع النهاري',
      }
    : {
        sections: 'Sections',
        runway: 'Runway',
        maison: 'The Maison',
        lookbook: 'Lookbook',
        shop: 'Shop',
        login: 'Login',
        search: 'Search',
        saved: 'Saved',
        bag: 'Bag',
        cart: 'Cart',
        departments: 'Departments',
        collections: 'Collections',
        clothing: 'Clothing',
        beauty: 'Beauty',
        accessories: 'Accessories',
        ourWorld: 'Our World',
        season: 'Spring Summer 2027',
        intro: 'A study in softness and strength. The new season collection from Maison Vell blends delicate textures and modern silhouettes, crafted for a more beautiful tomorrow.',
        look: 'Look',
        shopLook: 'Shop the look',
        stageLabel: 'Runway looks. Drag, scroll or use the arrow keys to change look.',
        pieces: 'Pieces in this look',
        save: 'Save',
        add: 'Add',
        darkMode: 'Switch to dark mode',
        lightMode: 'Switch to light mode',
      };

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('clothes-language', language);
    window.localStorage.setItem('clothes-theme', theme);
  }, [language, theme]);

  useEffect(() => {
    const stage = stageRef.current;
    const rail = railRef.current;
    const ring = ringRef.current;
    const roll = rollRef.current;
    if (!stage || !rail || !ring || !roll) return;

    const calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const people = LOOKS.map(([a, b], i) => ({
      e: modelRefs.current[i],
      r: (b - a) / (Y1 - Y0),
      f: '',
      o: '',
    }));
    const cards = cardRefs.current;

    let W = 0;
    let H = 0;
    let base = 0;
    let cardS = 0;
    let side = false;
    let dirty = true;
    let p = 0;
    let target = 0;
    let last = 0;

    let mx = 0;
    let my = 0;
    let cx = 0;
    let cy = 0;
    let down = false;
    let sx = 0;
    let st = 0;
    let moved = 0;
    let wheelT = 0;
    let rafId = 0;
    let cancelled = false;

    const PULL = () => Math.max(150, W * 0.2);

    function size() {
      if (!stage || !rail || !roll) return;
      W = stage.clientWidth;
      H = stage.clientHeight;
      base = H * 1.2;
      side = window.innerWidth <= 820;
      people.forEach((m) => {
        if (!m.e) return;
        m.e.style.width = `${base * m.r}px`;
        m.e.style.height = `${base}px`;
      });
      cardS = side ? 160 : rail.clientHeight / 3;
      cards.forEach((c) => {
        if (!c) return;
        c.style.height = side ? '100%' : `${cardS}px`;
      });
      const firstRow = roll.firstElementChild as HTMLElement | null;
      if (firstRow) {
        roll.style.setProperty('--h', String(firstRow.getBoundingClientRect().height));
      }
      dirty = true;
    }

    function paint() {
      if (!roll) return;
      people.forEach((m, i) => {
        if (!m.e) return;
        let d = wrap(i - p, N);
        if (d > N - 1) d -= N;
        const k = clamp(d + 1, 0, 6);
        const a = Math.floor(k);
        const b = Math.min(6, a + 1);
        const t = k - a;
        const mix = (A: number[]) => A[a] + (A[b] - A[a]) * t;
        const h = mix(KH) * H;
        const s = h / base;
        const w = h * m.r;
        const x = mix(KX) * W - w / 2;
        const y = mix(KF) * H - h;
        m.e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
        const f = mix(KB) / s;
        const fs = f < 0.2 ? 'none' : `blur(${f.toFixed(1)}px)`;
        const o = mix(KO).toFixed(3);
        if (fs !== m.f) {
          m.f = fs;
          m.e.style.filter = fs;
        }
        if (o !== m.o) {
          m.o = o;
          m.e.style.opacity = o;
        }
        m.e.style.zIndex = String(100 - Math.round(d * 10));
      });
      const all = cardS * ITEMS.length;
      cards.forEach((c, i) => {
        if (!c) return;
        let y = wrap(i * cardS - p * 2 * cardS, all);
        if (y > all - cardS) y -= all;
        c.style.transform = side
          ? `translate3d(${y.toFixed(1)}px,0,0)`
          : `translate3d(0,${y.toFixed(1)}px,0)`;
      });
      const firstRow = roll.firstElementChild as HTMLElement | null;
      const rowH = firstRow ? firstRow.offsetHeight : 0;
      roll.style.transform = `translate3d(0,${(-wrap(p, N) * rowH).toFixed(1)}px,0)`;
    }

    function frame(now: number) {
      if (!ring) return;
      const dt = Math.min(50, now - last) || 16;
      last = now;
      const was = p;
      if (calm) p = target;
      else p += (target - p) * (1 - Math.exp(-dt * 0.0072));
      if (Math.abs(target - p) < 0.0004) p = target;
      if (p !== was || dirty) {
        dirty = false;
        paint();
      }
      cx += (mx - cx) * 0.32;
      cy += (my - cy) * 0.32;
      ring.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
    }

    function loop(t: number) {
      frame(t);
      rafId = requestAnimationFrame(loop);
    }

    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') ring.classList.add('show');
    };
    const onPointerLeave = () => {
      ring.classList.remove('show');
    };
    const onPointerMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
      if (!down) return;
      const dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      target = st + dx / PULL();
    };
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('a')) return;
      down = true;
      sx = e.clientX;
      st = target;
      moved = 0;
      stage.setPointerCapture(e.pointerId);
      ring.classList.add('drag');
    };
    const release = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      ring.classList.remove('drag');
      if (moved < 6) {
        const hit = document
          .elementsFromPoint(e.clientX, e.clientY)
          .find((x) => x.classList && x.classList.contains('m')) as HTMLElement | undefined;
        if (hit && hit.dataset.i !== undefined) {
          let d = wrap(Number(hit.dataset.i) - target, N);
          d = Math.round(d);
          if (d > 0 && d < N) target = Math.round(target) + d;
        }
      } else {
        target = Math.round(target);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      target += clamp(e.deltaY + e.deltaX, -120, 120) / 420;
      window.clearTimeout(wheelT);
      wheelT = window.setTimeout(() => {
        target = Math.round(target);
      }, 150);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        target = Math.round(target) + 1;
      }
      if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        target = Math.round(target) - 1;
      }
    };

    window.addEventListener('resize', size);
    stage.addEventListener('pointerenter', onPointerEnter);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('wheel', onWheel, {passive: false});
    window.addEventListener('keydown', onKeyDown);

    size();
    rafId = requestAnimationFrame(loop);

    Promise.all(
      [MODELS, PIECES].map((u) => {
        const i = new Image();
        i.src = u;
        return i.decode().catch(() => {});
      }),
    )
      .then(() => document.fonts.ready)
      .then(() => {
        if (cancelled) return;
        size();
        paint();
        setReady(true);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(wheelT);
      window.removeEventListener('resize', size);
      stage.removeEventListener('pointerenter', onPointerEnter);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointerup', release);
      stage.removeEventListener('pointercancel', release);
      stage.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <>
      <div className="page">
        <header>
          <div className="r1">
            <a className="brand wide" href="#" aria-label="Maison Vell">
              Maison Vell
            </a>
            <nav className="tabs wide" aria-label={copy.sections}>
              <a className="on" href="#" aria-current="page">
                {copy.runway}
              </a>
              <a href="#">{copy.maison}</a>
              <a href="#">{copy.lookbook}</a>
              <a href="#">{copy.shop}</a>
            </nav>
            <div className="acct wide">
              <a href="#">{copy.login}</a>
              <a href="#" aria-label={copy.search}>
                <svg viewBox="0 0 24 24">
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m15.5 15.5 5 5" />
                </svg>
              </a>
              <a href="#" aria-label={copy.saved}>
                <svg viewBox="0 0 24 24">
                  <path d="M12 20S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.500 9C20.500 15 12 20 12 20Z" />
                </svg>
              </a>
              <a href="#" aria-label={copy.bag}>
                <svg viewBox="0 0 24 24">
                  <path d="M5 8h14l1 13H4Z" />
                  <path d="M9 10V6a3 3 0 0 1 6 0v4" />
                </svg>
              </a>
              <a href="#" aria-label={copy.cart}>
                {copy.cart} (<span id="cart">{cart}</span>)
              </a>
              <button
                type="button"
                className="tool-button"
                aria-label={theme === 'dark' ? copy.lightMode : copy.darkMode}
                title={theme === 'dark' ? copy.lightMode : copy.darkMode}
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="tool-button language-button"
                aria-label={language === 'en' ? 'Switch to Arabic' : 'Switch to English'}
                title={language === 'en' ? 'Switch to Arabic' : 'Switch to English'}
                onClick={() => setLanguage((current) => current === 'en' ? 'ar' : 'en')}
              >
                <Languages aria-hidden="true" />
                <span>{language === 'en' ? 'العربية' : 'English'}</span>
              </button>
            </div>
          </div>
          <nav className="r2 wide" aria-label={copy.departments}>
            <a href="#">{copy.collections}</a>
            <a href="#">{copy.clothing}</a>
            <a href="#">{copy.lookbook}</a>
            <a href="#">{copy.beauty}</a>
            <a href="#">{copy.accessories}</a>
            <a href="#">{copy.ourWorld}</a>
          </nav>
        </header>
        <main>
          <section
            className="stage"
            id="stage"
            ref={stageRef}
            aria-label={copy.stageLabel}
            tabIndex={0}
          >
            <div className="line" id="line">
              {LOOKS.map(([a, b], i) => (
                <div
                  key={i}
                  className="m"
                  data-i={i}
                  ref={(el) => {
                    modelRefs.current[i] = el;
                  }}
                >
                  <CropImage href={MODELS} x0={a} y0={Y0} w={b - a} h={Y1 - Y0} sheetW={960} sheetH={540} />
                </div>
              ))}
            </div>
            <div className="intro">
              <h2 className="wide">{copy.season}</h2>
              <p>{copy.intro}</p>
            </div>
            <div className="tag">
              <div className="look wide" aria-live="polite">
                <span>{copy.look}</span>
                <span className="win">
                  <span className="roll" id="roll" ref={rollRef}>
                    {ROLL_NUMBERS.map((num, idx) => (
                      <b key={idx}>{num}</b>
                    ))}
                  </span>
                </span>
              </div>
              <a className="shop wide" href="#">
                {copy.shopLook}
              </a>
            </div>
            <div className="ring" id="ring" ref={ringRef} />
          </section>
          <aside className="rail" id="rail" ref={railRef} aria-label={copy.pieces}>
            {ITEMS.map(([a, b, c, d, name, price], i) => (
              <article
                key={i}
                className={i % 2 ? 'card alt' : 'card'}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
              >
                <button
                  type="button"
                  className="fav"
                  aria-pressed={Boolean(saved[i])}
                  aria-label={`${copy.save} ${translateItem(name, language)}`}
                  onClick={() => setSaved((prev) => ({...prev, [i]: !prev[i]}))}
                >
                  <svg viewBox="0 0 24 24">
                    <path d="M12 20S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.600 4.600 0 0 1 20.500 9C20.500 15 12 20 12 20Z" />
                  </svg>
                </button>
                <span className="shot">
                  <CropImage href={PIECES} x0={a} y0={c} w={b - a} h={d - c} sheetW={960} sheetH={720} />
                </span>
                <div className="meta">
                  <h3 className="wide">{translateItem(name, language)}</h3>
                  <span>{price}</span>
                  <button
                    type="button"
                    className="add"
                    aria-label={`${copy.add} ${translateItem(name, language)} ${copy.cart}`}
                    onClick={() => setCart((n) => n + 1)}
                  />
                </div>
              </article>
            ))}
          </aside>
        </main>
      </div>
      <div className={ready ? 'wait gone' : 'wait'} id="wait" />
    </>
  );
}
