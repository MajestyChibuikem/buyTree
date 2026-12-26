import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion, useScroll, useTransform } from 'framer-motion';
import useSmoothScroll from '../hooks/useSmoothScroll';

const brand = 'BUYTREE';

const HERO_LEFT =
  '/images/hero-left.png';
const HERO_RIGHT =
  '/images/hero-right.png';

// Section 2 images (left / right / large "blown up" image)
const WHO_LEFT =
  'https://framerusercontent.com/images/LpOI2nu5puE541zFY6qCNYUnm4.png?width=896&height=1280';
const WHO_RIGHT =
  'https://framerusercontent.com/images/0qUEzVXR8RJEfI0oag2iWsNiH2A.png?width=904&height=1200';
const WHO_BIG =
  'https://framerusercontent.com/images/tizU5jI420nBgVarza7aTqNZDVc.png?width=1024&height=1024';


function scrollToRef(ref) {
  if (!ref?.current) return;
  ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function PureVisualsTemplate() {
  const navigate = useNavigate();

  const aboutRef = useRef(null);
  const contactRef = useRef(null);
  const heroRef = useRef(null);

  // Lenis smooth scroll — smooths the actual browser scroll position
  useSmoothScroll(1.4);

  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // All transforms derive from the smoothed progress — no per-transform springs needed.
  // Panel split — images start off-screen, slide in to cover BUYTREE text
  const leftX = useTransform(heroProgress, [0, 0.55, 1], ['-120%', '0%', '0%']);
  const rightX = useTransform(heroProgress, [0, 0.55, 1], ['120%', '0%', '0%']);
  const splitOpacity = useTransform(heroProgress, [0, 0.2, 0.55, 1], [0, 1, 1, 1]);

  // BUYTREE teal color — starts fully visible, fades as images cover it
  const brandColorOpacity = useTransform(heroProgress, [0, 0.35, 0.55, 1], [1, 1, 0.15, 0.15]);

  // BUYTREE starts big, shrinks as images slide in to cover it
  const brandY = useTransform(heroProgress, [0, 1], ['-20%', '-20%']);
  const brandScale = useTransform(heroProgress, [0, 0.55, 1], [1.8, 1, 1]);

  // Tagline texts — visible at start, fade out as images arrive
  const taglineOpacity = useTransform(heroProgress, [0, 0.35, 0.55, 1], [1, 1, 0, 0]);
  const taglineLeftX = useTransform(heroProgress, [0, 1], ['0px', '0px']);
  const taglineRightX = useTransform(heroProgress, [0, 1], ['0px', '0px']);
  // Once faded out, the first screen's buttons can't be clicked or tabbed to
  const heroCtaVisibility = useTransform(taglineOpacity, (opacity) => (opacity > 0.05 ? 'visible' : 'hidden'));

  // Section 2: sticky text + images translating upward.
  const whoRef = useRef(null);
  const { scrollYProgress: whoProgress } = useScroll({
    target: whoRef,
    offset: ['start start', 'end start'],
  });
  const whoImgsY = useTransform(whoProgress, [0, 0.5, 1], ['0%', '-100%', '-100%']);
  const whoImgsScale = useTransform(whoProgress, [0, 1], [1, 1.08]);

  // Section 3: "THE IDEA" + store panels sliding in over it
  const ideaRef = useRef(null);
  const { scrollYProgress: ideaProgress } = useScroll({
    target: ideaRef,
    offset: ['start end', 'end start'],
  });
  const ideaImgY = useTransform(ideaProgress, [0, 1], ['0%', '-15%']);
  const ideaTextOpacity = useTransform(ideaProgress, [0, 0.15, 0.3], [0, 0, 1]);
  const ideaTextY = useTransform(ideaProgress, [0, 0.15, 0.3], ['40px', '40px', '0px']);
  // Store panels slide in mid-scroll, then hold in view before next section
  const storeLeftX = useTransform(ideaProgress, [0.35, 0.55], ['-100%', '0%']);
  const storeRightX = useTransform(ideaProgress, [0.35, 0.55], ['100%', '0%']);

  // Section 5: "THE REACH" — parallax + stats
  const reachRef = useRef(null);
  const { scrollYProgress: reachProgress } = useScroll({
    target: reachRef,
    offset: ['start end', 'end start'],
  });
  const reachImgY = useTransform(reachProgress, [0, 1], ['0%', '-15%']);
  const reachTextOpacity = useTransform(reachProgress, [0, 0.3, 0.5], [0, 0, 1]);

  // Section 6: "YOUR TURN" CTA
  const ctaRef = useRef(null);
  const { scrollYProgress: ctaProgress } = useScroll({
    target: ctaRef,
    offset: ['start end', 'end start'],
  });
  const ctaTextOpacity = useTransform(ctaProgress, [0, 0.25, 0.5], [0, 0, 1]);
  const ctaTextScale = useTransform(ctaProgress, [0, 0.25, 0.5], [0.85, 0.85, 1]);

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Sticky-ish liquid nav */}
      <header className="fixed top-0 left-0 right-0 z-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative flex items-center justify-between rounded-2xl border border-white/10 bg-white/70 px-5 py-3 backdrop-blur-xl">
            <div className="absolute inset-0 -z-10 rounded-2xl purevisuals-liquid-bg" />
            <div className="relative flex items-center gap-3">
              <span className="text-sm font-medium tracking-wide text-black/90">
                {brand}
              </span>
            </div>

            <nav className="relative flex items-center gap-6">
              <button
                type="button"
                onClick={() => scrollToRef(aboutRef)}
                className="text-sm font-medium text-black/80 hover:text-black"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => scrollToRef(contactRef)}
                className="hidden sm:block text-sm font-medium text-black/80 hover:text-black"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => navigate('/demo')}
                className="rounded-full px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap transition-opacity hover:opacity-90"
                style={{ backgroundColor: '#056363' }}
              >
                Try the demo
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Fixed hero — always behind, never moves */}
      <div className="fixed inset-0 z-0 overflow-hidden bg-[#e4e4e7]">
        {/* Background split panels */}
        <Motion.div
          className="pointer-events-none absolute inset-0 flex z-20"
          style={{ opacity: splitOpacity }}
          aria-hidden="true"
        >
          <Motion.div
            className="relative h-full w-1/2 overflow-hidden"
            style={{ x: leftX, willChange: 'transform' }}
          >
            <img
              src={HERO_LEFT}
              alt=""
              className="h-full w-full object-cover"
            />
          </Motion.div>
          <Motion.div
            className="relative h-full w-1/2 overflow-hidden"
            style={{ x: rightX, willChange: 'transform' }}
          >
            <img
              src={HERO_RIGHT}
              alt=""
              className="h-full w-full object-cover"
            />
          </Motion.div>
        </Motion.div>

        {/* Title overlay (truly centered in viewport) */}
        <div className="absolute inset-0 z-10 flex flex-col items-center px-6 [--brand-size:min(9.8vw,160px,17svh)]">
          {/* Brand text — centered, then moves up + scales on scroll */}
          <Motion.div
            className="absolute top-1/2 left-1/2 text-center"
            style={{ y: brandY, scale: brandScale, x: '-50%', translateY: '-50%', transformOrigin: 'center center', willChange: 'transform' }}
          >
            {/* Sized from the screen so the word, scaled up 1.8 times, leaves room for what's below */}
            <Motion.div
              className="text-[length:var(--brand-size)] font-extrabold tracking-widest leading-none"
              style={{ color: '#056363', opacity: brandColorOpacity }}
            >
              {brand}
            </Motion.div>
          </Motion.div>

          {/* Tagline, what BuyTree does, and where to start. Fades as the images arrive. */}
          <Motion.div
            className="absolute inset-x-0 bottom-0 top-[max(56%,calc(50%+0.62*var(--brand-size)))] flex flex-col items-center gap-6 px-6 sm:px-8 pb-6 [@media(max-height:480px)]:gap-4 [@media(max-height:480px)]:pt-4"
            style={{ opacity: taglineOpacity, visibility: heroCtaVisibility }}
          >
            <div className="flex w-full max-w-5xl items-center justify-between gap-6 [@media(max-height:480px)]:hidden">
              <Motion.div
                className="text-[22px] font-light italic leading-tight text-black sm:text-[36px]"
                style={{ x: taglineLeftX }}
              >
                Grow Your Brand<br />With A
              </Motion.div>
              <Motion.div
                className="text-right text-[22px] font-light italic leading-tight text-black sm:text-[36px]"
                style={{ x: taglineRightX }}
              >
                Store Built<br />For You
              </Motion.div>
            </div>
            <p className="max-w-3xl text-center text-[17px] leading-snug text-black/80 sm:text-[20px]">
              Your own online store. Customers order and pay, and the money goes to your bank.
            </p>
            <div className="flex w-full items-center justify-center gap-3 sm:gap-5">
              <button
                type="button"
                onClick={() => navigate('/demo')}
                className="rounded-full border-2 px-5 py-3.5 text-[16px] font-semibold text-white whitespace-nowrap transition-opacity hover:opacity-90 sm:px-10 sm:py-4 sm:text-[18px]"
                style={{ backgroundColor: '#056363', borderColor: '#056363' }}
              >
                Try the demo
              </button>
              <button
                type="button"
                onClick={() => navigate('/waitlist')}
                className="rounded-full border-2 px-5 py-3.5 text-[16px] font-semibold whitespace-nowrap transition-colors hover:bg-black/5 sm:px-10 sm:py-4 sm:text-[18px]"
                style={{ borderColor: '#056363', color: '#056363' }}
              >
                Join the waitlist
              </button>
            </div>
          </Motion.div>

          {/* Scrolling brand logos — fades at edges, infinite seamless loop */}
          
        </div>
      </div>

      {/* Invisible spacer — gives scroll room for hero animations. It lies over the
          hero, so it must let taps through to the buttons there. */}
      <div ref={heroRef} className="pointer-events-none relative z-0 h-[285vh]" />

      {/* Section 2 (sticky text, moving images) */}
      <section
        ref={whoRef}
        id="about"
        className="relative scroll-mt-28 bg-black z-30"
        style={{ transform: 'translate3d(0,0,0)' }}
      >
        {/* Gradient fade from transparent to black — softens the hard edge */}
        <div className="absolute top-0 left-0 right-0 -translate-y-full h-[30vh] bg-gradient-to-b from-transparent to-black z-30 pointer-events-none" />
        <div className="relative h-[230vh]">
          {/* Images that move up + disappear — clipped independently */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <Motion.div
              className="absolute inset-0"
              style={{ y: whoImgsY, scale: whoImgsScale, willChange: 'transform' }}
              aria-hidden="true"
            >
              {/* Image 1 — far left, bigger */}
              <div className="absolute left-[2%] top-[10%] h-[50%] w-[30%] overflow-hidden rounded-2xl">
                <img
                  src={WHO_LEFT}
                  alt=""
                  className="h-full w-full object-cover blur-[2px] saturate-120"
                  style={{ transform: 'translate3d(0,0,0)' }}
                />
              </div>
              <div className="absolute left-[2%] top-[62%] w-[30%] px-1">
                <p className="text-[18px] font-light text-white/50 leading-snug">
                  See every order the moment it drops.
                </p>
              </div>
              {/* Image 2 — far right, starts at 5/6th height of image 1 */}
              <div className="absolute right-[2%] top-[52%] h-[45%] w-[28%] overflow-hidden rounded-2xl">
                <img
                  src={WHO_RIGHT}
                  alt=""
                  className="h-full w-full object-cover blur-[1px] saturate-120"
                  style={{ transform: 'translate3d(0,0,0)' }}
                />
              </div>
              <div className="absolute right-[2%] top-[99%] w-[28%] px-1 text-right">
                <p className="text-[18px] font-light text-white/50 leading-snug">
                  Your brand. Your identity. Worn and sold.
                </p>
              </div>
              {/* Image 3 — far left, starts at 5/6th height of image 2 */}
              <div className="absolute left-[2%] top-[82%] h-[40%] w-[50%] overflow-hidden rounded-3xl">
                <img
                  src={WHO_BIG}
                  alt=""
                  className="h-full w-full object-cover opacity-70 blur-[6px]"
                  style={{ transform: 'translate3d(0,0,0)' }}
                />
              </div>
              <div className="absolute left-[2%] top-[124%] w-[50%] px-1">
                <p className="text-[18px] font-light text-white/50 leading-snug">
                  Built on the tools that scale.
                </p>
              </div>
            </Motion.div>
          </div>

          {/* Sticky editorial text */}
          <div className="sticky top-24 px-6 pb-20">
            <div className="mx-auto max-w-7xl">
              <div className="text-[72px] font-extrabold tracking-tight leading-[0.95] sm:text-[96px]" style={{ color: '#65E4CF' }}>
                We Build Stores<br />That Sell
              </div>
              <p className="mt-8 max-w-2xl text-[22px] leading-relaxed text-white/50 font-light ml-auto text-right">
                BuyTree turns your brand into an online storefront — no code, no wait, no limits.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3 — THE IDEA (dark bg, sticky — store panels close over it) */}
      <div ref={ideaRef} className="relative z-10" style={{ height: '235vh' }}>
        <div className="sticky top-0 h-screen overflow-hidden bg-black" style={{ transform: 'translate3d(0,0,0)' }}>
          <Motion.div
            className="absolute inset-0"
            style={{ y: ideaImgY, willChange: 'transform', transform: 'translate3d(0,0,0)' }}
          >
            <img
              src="https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=1920&q=80"
              alt=""
              className="h-[115%] w-full object-cover brightness-[0.35]"
            />
          </Motion.div>
          {/* "THE IDEA" text */}
          <div className="relative z-10 flex h-full items-center justify-center px-6">
            <Motion.div
              className="text-center"
              style={{ opacity: ideaTextOpacity, y: ideaTextY, willChange: 'transform, opacity' }}
            >
              <div className="text-[64px] font-extrabold tracking-tight leading-[0.95] sm:text-[96px]" style={{ color: '#65E4CF' }}>
                Every brand starts<br />with an idea.
              </div>
              <p className="mt-6 max-w-2xl mx-auto text-[22px] leading-relaxed text-white/50 font-light">
                We give it a storefront, a checkout, and a customer base — in minutes.
              </p>
            </Motion.div>
          </div>
          {/* Store panels — slide in over "THE IDEA" as you keep scrolling */}
          <div className="absolute inset-0 z-20 flex pointer-events-none" style={{ transform: 'translate3d(0,0,0)' }}>
            <Motion.div
              className="h-full w-[70%] shrink-0 overflow-hidden bg-[#e4e4e7] pointer-events-auto"
              style={{ x: storeLeftX, willChange: 'transform', transform: 'translate3d(0,0,0)' }}
            >
              <img
                src="https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=1920&q=80"
                alt=""
                className="h-full w-full object-cover"
              />
            </Motion.div>
            <Motion.div
              className="flex h-full w-[30%] shrink-0 items-center bg-[#e4e4e7] px-8 md:px-14 pointer-events-auto"
              style={{ x: storeRightX, willChange: 'transform', transform: 'translate3d(0,0,0)' }}
            >
              <div>
                <div className="text-[40px] font-extrabold tracking-tight leading-[0.95] text-black/85 sm:text-[56px]">
                  We make<br />it real.
                </div>
                <p className="mt-6 text-[18px] leading-relaxed font-light italic" style={{ color: '#056363' }}>
                  Your store. Your brand.<br />Live in minutes.
                </p>
              </div>
            </Motion.div>
          </div>
        </div>
      </div>

      {/* Section 5 — THE REACH (dark bg, full-bleed) */}
      <section
        ref={reachRef}
        className="relative z-10 h-screen overflow-hidden bg-black"
      >
        <Motion.div
          className="absolute inset-0"
          style={{ y: reachImgY, willChange: 'transform' }}
        >
          <img
            src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1920&q=80"
            alt=""
            className="h-[115%] w-full object-cover brightness-[0.3]"
          />
        </Motion.div>
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-6">
          <Motion.div style={{ opacity: reachTextOpacity, willChange: 'opacity' }}>
            <div className="text-center text-[56px] font-extrabold tracking-tight leading-[0.95] text-white sm:text-[88px]">
              Across campuses.<br />Across states.
            </div>
            <p className="mt-6 text-center text-[22px] font-light italic text-white/40">
              From dorm rooms to delivery trucks — BuyTree sellers are everywhere.
            </p>
          </Motion.div>
        </div>
      </section>

      {/* Section 6 — YOUR TURN (cinematic CTA) */}
      <section
        ref={ctaRef}
        className="relative z-10 h-screen overflow-hidden bg-black"
      >
        <div className="absolute inset-0">
          <img
            src="https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=1920&q=80"
            alt=""
            className="h-full w-full object-cover brightness-[0.2]"
          />
        </div>
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-6">
          <Motion.div
            className="text-center"
            style={{ opacity: ctaTextOpacity, scale: ctaTextScale, willChange: 'transform, opacity' }}
          >
            <div className="text-[80px] font-extrabold tracking-tight leading-none sm:text-[120px]" style={{ color: '#65E4CF' }}>
              Your turn.
            </div>
            <p className="mt-6 text-[20px] font-light text-white/50">
              Run a demo shop right now, or join the waitlist and we'll email you when it's your turn.
            </p>
            <div className="mt-12 flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={() => navigate('/demo')}
                className="rounded-full border-2 px-10 py-4 text-[18px] font-semibold text-black transition-opacity hover:opacity-90"
                style={{ backgroundColor: '#65E4CF', borderColor: '#65E4CF' }}
              >
                Try the demo
              </button>
              <button
                type="button"
                onClick={() => navigate('/waitlist')}
                className="rounded-full border-2 px-10 py-4 text-[18px] font-semibold transition-colors hover:bg-white/5"
                style={{ borderColor: '#65E4CF', color: '#65E4CF' }}
              >
                Join the waitlist
              </button>
            </div>
          </Motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer
        ref={contactRef}
        id="contact"
        className="relative bg-black pt-16 pb-10 z-10"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col items-center justify-between gap-10 md:flex-row md:items-start">
            <div>
              <div className="text-2xl font-extrabold tracking-widest" style={{ color: '#65E4CF' }}>
                {brand}
              </div>
              <p className="mt-3 max-w-xs text-[16px] leading-relaxed text-white/40">
                The simplest way to launch your online store and start selling to your community.
              </p>
            </div>
            <div className="flex gap-16 text-[16px]">
              <div>
                <div className="font-semibold tracking-wide text-white/70">Product</div>
                <div className="mt-4 flex flex-col gap-3 text-white/40">
                  <button type="button" onClick={() => scrollToRef(aboutRef)} className="text-left hover:text-white/60">About</button>
                  <button type="button" className="text-left hover:text-white/60">Features</button>
                </div>
              </div>
              <div>
                <div className="font-semibold tracking-wide text-white/70">Legal</div>
                <div className="mt-4 flex flex-col gap-3 text-white/40">
                  <button type="button" className="text-left hover:text-white/60">Privacy</button>
                  <button type="button" className="text-left hover:text-white/60">Terms</button>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-14 border-t border-white/10 pt-6 text-center text-sm text-white/30">
            &copy; {new Date().getFullYear()} BuyTree. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

