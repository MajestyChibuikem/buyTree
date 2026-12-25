import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion as Motion, useScroll, useTransform } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import useSmoothScroll from '../hooks/useSmoothScroll';
import { STORE_SETUP_PATH } from '../utils/portalHome';

const HERO_IMAGE = 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=1920&q=80';
const CLOSING_IMAGE = 'https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=1920&q=80';

const STEPS = [
  { title: 'Name it.', text: 'Pick your store name and what you sell. Your store gets its own link.' },
  { title: 'Fill it.', text: 'Upload photos, set prices, add details. Simple as posting on Instagram.' },
  { title: 'Share it.', text: 'Drop your link on WhatsApp, Instagram or anywhere your customers are.' },
];

/** Fades its content in as it scrolls into view. */
function Reveal({ children, className }) {
  return (
    <Motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </Motion.div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const heroRef = useRef(null);
  useSmoothScroll(1.4);

  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const imageY = useTransform(scrollYProgress, [0, 1], ['0%', '12%']);
  const titleY = useTransform(scrollYProgress, [0, 1], ['0%', '-25%']);

  useEffect(() => {
    // This page is for new sellers; buyers' accounts belong to the stores they shop at.
    if (user?.seller) navigate('/seller/dashboard');
  }, [user, navigate]);

  const start = user ? STORE_SETUP_PATH : '/signup';

  return (
    <div className="bg-black text-white font-cinematic">
      <header className="absolute top-0 inset-x-0 z-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-6 flex items-center justify-between gap-4">
          <Link to="/" className="font-black tracking-widest text-sm text-cinematic-light">BUYTREE</Link>
          {!user && (
            <Link to="/login" className="py-2 text-xs font-bold uppercase tracking-widest text-white/70 hover:text-white transition-colors">
              Seller login
            </Link>
          )}
        </div>
      </header>

      {/* Full-bleed opening */}
      <section ref={heroRef} className="relative min-h-[100svh] overflow-hidden flex items-end">
        <Motion.div className="absolute inset-0" style={{ y: imageY, willChange: 'transform' }} aria-hidden="true">
          <img src={HERO_IMAGE} alt="" className="h-full w-full object-cover brightness-[0.35]" style={{ transform: 'translate3d(0,0,0)' }} />
        </Motion.div>
        <Motion.div className="relative z-10 w-full max-w-7xl mx-auto px-6 lg:px-12 pt-32 pb-16 sm:pb-24" style={{ y: titleY, willChange: 'transform' }}>
          <h1 className="text-[clamp(3.5rem,13vw,8.5rem)] font-extrabold tracking-tight leading-[0.92]">
            Your store.<br />
            <span className="text-cinematic-light">Your name on it.</span>
          </h1>
          <p className="mt-8 max-w-xl text-xl sm:text-2xl font-light leading-relaxed text-white/60">
            Open an online store in minutes. No code, no monthly fees.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4">
            <Link to={start} className="rounded-full bg-cinematic-light px-10 py-4 text-center text-lg font-semibold text-black hover:opacity-90 transition-opacity">
              Create your store
            </Link>
            <Link to="/demo" className="rounded-full border border-white/30 px-10 py-4 text-center text-lg font-semibold hover:bg-white/10 transition-colors">
              Try the demo
            </Link>
          </div>
        </Motion.div>
      </section>

      {/* How sellers are paid */}
      <section className="bg-[#e4e4e7] text-zinc-900">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-24 sm:py-40">
          <Reveal>
            <h2 className="text-[clamp(3rem,10vw,7.5rem)] font-extrabold tracking-tight leading-[0.95] text-[#056363]">
              Sell today.<br />Paid automatically.
            </h2>
          </Reveal>
          <div className="mt-16 sm:mt-24 grid lg:grid-cols-2 gap-12 lg:gap-24 lg:items-end">
            <Reveal>
              <p className="text-xl sm:text-2xl font-light leading-relaxed text-zinc-600">
                Customers pay through Paystack. Your share of every order goes straight to your bank account,
                normally the next working day. There's nothing to request and nothing to chase.
              </p>
            </Reveal>
            <Reveal>
              <dl className="border-t-2 border-zinc-900">
                <div className="flex justify-between items-baseline gap-4 py-5 border-b border-zinc-400/50">
                  <dt className="text-zinc-600">Customer buys a jacket</dt>
                  <dd className="text-xl font-bold">₦28,000</dd>
                </div>
                <div className="flex justify-between items-baseline gap-4 py-5 border-b border-zinc-400/50">
                  <dt className="text-zinc-600">BuyTree's 5%, card charges included</dt>
                  <dd className="text-xl font-bold">₦1,400</dd>
                </div>
                <div className="flex flex-wrap justify-between items-baseline gap-x-4 pt-6">
                  <dt className="font-bold">Sent to your bank</dt>
                  <dd className="text-5xl sm:text-6xl font-extrabold tracking-tight text-[#056363]">₦26,600</dd>
                </div>
              </dl>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Getting started */}
      <section className="bg-black">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-24 sm:py-40">
          <ol>
            {STEPS.map((step) => (
              <li key={step.title} className="border-t border-white/15 py-10 sm:py-14 last:pb-0">
                <Reveal className="grid lg:grid-cols-2 gap-4 lg:gap-24 lg:items-end">
                  <h3 className="text-[clamp(3rem,9vw,6.5rem)] font-extrabold tracking-tight leading-[0.95] text-cinematic-light">{step.title}</h3>
                  <p className="text-xl sm:text-2xl font-light leading-relaxed text-white/50">{step.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing call */}
      <section className="relative min-h-[90svh] overflow-hidden flex items-center justify-center">
        <img src={CLOSING_IMAGE} alt="" className="absolute inset-0 h-full w-full object-cover brightness-[0.2]" />
        <Reveal className="relative z-10 px-6 py-24 text-center">
          <h2 className="text-[clamp(4rem,14vw,8.5rem)] font-extrabold tracking-tight leading-none text-cinematic-light">Your turn.</h2>
          <p className="mt-6 text-xl font-light text-white/60">Free to start. You only pay when you sell.</p>
          <Link to={start} className="mt-12 inline-block rounded-full bg-cinematic-light px-10 py-4 text-lg font-semibold text-black hover:opacity-90 transition-opacity">
            Create your store
          </Link>
        </Reveal>
      </section>

      <footer className="border-t border-white/10 px-6 py-8 text-center text-sm text-white/40">
        &copy; {new Date().getFullYear()} BuyTree. All rights reserved.
      </footer>
    </div>
  );
}
