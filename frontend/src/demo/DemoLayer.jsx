// Everything the visitor sees only in demo mode: the simulated customers ticking
// along, notifications for new orders, and the small demo menu.
// Loaded lazily from App.jsx, and only while demo mode is on.

import { useCallback, useEffect, useRef, useState } from 'react';
import useEscapeKey from '../hooks/useEscapeKey';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
  DEMO_NOTICE_EVENT,
  announceDataChanged,
  exitDemo,
  loadState,
  updateState,
} from './storage';
import { simulate } from './engine';

const TICK_MS = 2000;
const NOTICE_MS = 8000;

const KIND_STYLE = {
  order: { dot: 'bg-emerald-500', label: 'New sale' },
  delivered: { dot: 'bg-sky-500', label: 'Delivered' },
  review: { dot: 'bg-amber-400', label: 'Review' },
  warning: { dot: 'bg-red-500', label: 'Heads up' },
};

function useSimulation(onNotice) {
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      try {
        const { notices, changed } = updateState((state) => simulate(state));
        if (changed) announceDataChanged();
        notices.forEach(onNotice);
      } catch (error) {
        console.error('Demo simulation stopped:', error);
      }
    };
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [onNotice]);
}

function Notices({ notices, onDismiss, onAction }) {
  return (
    <div className="fixed top-20 lg:top-4 right-4 left-4 sm:left-auto sm:w-[380px] z-[120] flex flex-col gap-3 pointer-events-none">
      <AnimatePresence initial={false}>
        {notices.map((notice) => {
          const style = KIND_STYLE[notice.kind] || KIND_STYLE.order;
          return (
            <Motion.div
              key={notice.id}
              layout
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-auto bg-zinc-950 text-white rounded-2xl shadow-2xl border border-white/10 p-4"
              role="status"
            >
              <div className="flex items-start gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${style.dot}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{style.label}</p>
                  <p className="font-bold text-sm mt-1">{notice.title}</p>
                  <p className="text-sm text-white/70 mt-1 leading-snug">{notice.message}</p>
                  {notice.action && (
                    <button
                      type="button"
                      onClick={() => onAction(notice)}
                      className="mt-3 text-xs font-bold uppercase tracking-widest text-cinematic-light hover:text-white"
                    >
                      {notice.action.label} →
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(notice.id)}
                  className="text-white/40 hover:text-white text-lg leading-none"
                  aria-label="Dismiss"
                >
                  ×
                </button>
              </div>
            </Motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function DemoMenu({ shop }) {
  const [open, setOpen] = useState(false);
  useEscapeKey(open, () => setOpen(false));
  const navigate = useNavigate();
  const location = useLocation();
  const onShop = location.pathname.startsWith('/shop/') || ['/cart', '/checkout'].includes(location.pathname);

  const go = (to) => {
    setOpen(false);
    navigate(to);
  };

  const startOver = () => {
    if (!window.confirm('Start over? Your demo shop, its products and orders will be deleted.')) return;
    exitDemo({ discard: true });
    window.location.assign('/demo');
  };

  const leave = () => {
    exitDemo();
    window.location.assign('/');
  };

  return (
    <div className="fixed left-4 bottom-24 z-[45] lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 lg:z-[110] font-cinematic">
      <AnimatePresence>
        {open && (
          <Motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            className="mb-3 w-[300px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-zinc-200 p-5 text-zinc-900"
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Demo shop</p>
            <p className="font-black text-lg mt-1 truncate">{shop?.shop_name}</p>
            <p className="text-sm text-zinc-600 mt-2 leading-snug">
              Customers here are simulated and no money moves. Everything else works the way your real shop will.
            </p>
            <div className="mt-4 grid gap-2">
              {onShop ? (
                <button type="button" onClick={() => go('/seller/dashboard')} className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-bold uppercase tracking-widest hover:bg-cinematic-dark">
                  Back to dashboard
                </button>
              ) : (
                <button type="button" onClick={() => go(`/shop/${shop?.shop_slug}`)} className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-bold uppercase tracking-widest hover:bg-cinematic-dark">
                  See my storefront
                </button>
              )}
              <button type="button" onClick={() => go('/waitlist')} className="w-full py-2.5 rounded-xl border-2 border-zinc-900 text-zinc-900 text-xs font-bold uppercase tracking-widest hover:bg-zinc-900 hover:text-white">
                Get early access
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={startOver} className="flex-1 py-2 text-xs font-bold text-zinc-500 hover:text-zinc-900">
                  Start over
                </button>
                <button type="button" onClick={leave} className="flex-1 py-2 text-xs font-bold text-zinc-500 hover:text-red-600">
                  Exit demo
                </button>
              </div>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full bg-zinc-950 text-white shadow-xl border border-white/10 hover:bg-zinc-800"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        <span className="text-xs font-bold uppercase tracking-widest">Demo</span>
        <span className="text-xs text-white/50 hidden sm:inline">· no real money</span>
      </button>
    </div>
  );
}

export default function DemoLayer() {
  const navigate = useNavigate();
  const [notices, setNotices] = useState([]);
  const [shop] = useState(() => loadState()?.shop || null);
  const counter = useRef(0);

  // Demo mode is on but its data is gone (cleared storage): leave demo mode cleanly.
  useEffect(() => {
    if (!loadState()) {
      exitDemo();
      window.location.assign('/demo');
    }
  }, []);

  const dismiss = useCallback((id) => setNotices((list) => list.filter((n) => n.id !== id)), []);

  const show = useCallback(
    (notice) => {
      const id = ++counter.current;
      setNotices((list) => [{ ...notice, id }, ...list].slice(0, 3));
      setTimeout(() => dismiss(id), NOTICE_MS);
    },
    [dismiss]
  );

  useSimulation(show);

  useEffect(() => {
    const onNotice = (event) => show(event.detail);
    window.addEventListener(DEMO_NOTICE_EVENT, onNotice);
    return () => window.removeEventListener(DEMO_NOTICE_EVENT, onNotice);
  }, [show]);

  const act = (notice) => {
    dismiss(notice.id);
    navigate(notice.action.to);
  };

  if (!shop) return null;
  return (
    <>
      <Notices notices={notices} onDismiss={dismiss} onAction={act} />
      <DemoMenu shop={shop} />
    </>
  );
}
