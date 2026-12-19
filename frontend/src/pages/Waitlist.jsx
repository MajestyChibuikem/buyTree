import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { loadState } from '../demo/storage';

// Saves straight to the `waitlist` table in Supabase (migration 024) with the
// public anon key, so it works before the backend is hosted. The anon role can
// only add rows, never read them.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function joinWaitlist(entry) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('The waitlist is not connected yet. Please try again soon.');
  }
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };
  // Legacy anon keys are JWTs and also go in Authorization. Newer publishable
  // keys (sb_publishable_…) aren't JWTs and only go in the apikey header.
  if (SUPABASE_ANON_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  const response = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/waitlist`, {
    method: 'POST',
    headers,
    body: JSON.stringify(entry),
  });
  // 409: this email is already on the list, which is fine.
  if (!response.ok && response.status !== 409) {
    throw new Error('Something went wrong. Please try again.');
  }
}

export default function Waitlist() {
  const demoShop = loadState()?.shop;
  const [form, setForm] = useState({
    name: '',
    email: '',
    shop_name: demoShop?.shop_name || '',
    what_they_sell: '',
  });
  const [status, setStatus] = useState('idle'); // idle | saving | done
  const [error, setError] = useState('');

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setStatus('saving');
    try {
      await joinWaitlist({
        email: form.email.trim().toLowerCase(),
        name: form.name.trim() || null,
        shop_name: form.shop_name.trim() || null,
        what_they_sell: form.what_they_sell.trim() || null,
        source: demoShop ? 'demo' : 'website',
      });
      setStatus('done');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  };

  const input =
    'mt-3 w-full bg-transparent border-b-2 border-white/20 focus:border-cinematic-light outline-none py-3 text-xl font-bold placeholder:text-white/25';

  return (
    <div className="min-h-screen bg-black text-white font-cinematic">
      <header className="max-w-3xl mx-auto px-6 py-6 flex items-center justify-between">
        <Link to="/" className="font-black tracking-widest text-sm text-cinematic-light">BUYTREE</Link>
        <Link to="/demo" className="text-xs font-bold uppercase tracking-widest text-white/60 hover:text-white">
          Try the demo
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-6 pb-24">
        {status === 'done' ? (
          <Motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-16">
            <p className="text-cinematic-light text-xs font-bold uppercase tracking-[0.3em]">You're on the list</p>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tighter leading-[0.95] mt-4">Thank you{form.name ? `, ${form.name.split(' ')[0]}` : ''}.</h1>
            <p className="text-white/60 text-lg mt-6 leading-relaxed">
              We'll email {form.email.trim()} as soon as BuyTree is ready for your shop. Early sellers get set up first.
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link to={demoShop ? '/seller/dashboard' : '/demo'} className="px-8 py-3 rounded-full bg-cinematic-light text-black font-bold">
                {demoShop ? 'Back to my demo shop' : 'Try the demo'}
              </Link>
              <Link to="/" className="px-8 py-3 rounded-full border border-white/30 font-bold hover:bg-white/10">Home</Link>
            </div>
          </Motion.div>
        ) : (
          <Motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <p className="text-cinematic-light text-xs font-bold uppercase tracking-[0.3em] mt-10">Early access</p>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tighter leading-[0.95] mt-4">Launch your store with BuyTree.</h1>
            <p className="text-white/60 text-lg mt-6 leading-relaxed">
              We're opening to sellers in small groups. Leave your details and we'll reach out when it's your turn.
            </p>

            <form onSubmit={submit} className="mt-12 space-y-8" noValidate>
              <div className="grid sm:grid-cols-2 gap-8">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Your name</span>
                  <input value={form.name} onChange={set('name')} maxLength={100} autoComplete="name" className={input} placeholder="Ada Okafor" />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Email *</span>
                  <input type="email" value={form.email} onChange={set('email')} maxLength={255} autoComplete="email" required className={input} placeholder="you@example.com" />
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-8">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">Shop name</span>
                  <input value={form.shop_name} onChange={set('shop_name')} maxLength={100} className={input} placeholder="Ada's Corner" />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/50">What do you sell?</span>
                  <input value={form.what_they_sell} onChange={set('what_they_sell')} maxLength={200} className={input} placeholder="Thrift clothes, cakes…" />
                </label>
              </div>

              {error && <p className="text-red-400 text-sm font-bold" role="alert">{error}</p>}

              <button
                type="submit"
                disabled={status === 'saving'}
                className="w-full sm:w-auto px-10 py-4 rounded-full bg-cinematic-light text-black text-lg font-bold hover:opacity-90 disabled:opacity-50"
              >
                {status === 'saving' ? 'Joining…' : 'Join the waitlist'}
              </button>
              <p className="text-xs text-white/40">We'll only use your email to tell you about BuyTree access.</p>
            </form>
          </Motion.div>
        )}
      </main>
    </div>
  );
}
