import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useShopAccount } from '../context/ShopAccountContext';
import { useShopContext } from '../context/ShopContext';
import { brandStyle } from '../utils/brand';
import { shopPath } from '../utils/shopScope';

// Where a buyer may be sent after logging in. Always a page of this shop.
const NEXT_PAGES = ['/cart', '/checkout', '/orders'];

const inputClass =
  'w-full bg-white border border-zinc-300 px-4 py-3 text-base text-zinc-900 focus:outline-none focus:border-zinc-900';

function Field({ label, id, ...input }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold text-zinc-900 mb-1.5">{label}</label>
      <input id={id} name={id} className={inputClass} {...input} />
    </div>
  );
}

// A buyer's login and signup at one shop: /shop/:shopSlug/login and /signup.
export default function ShopLogin({ mode }) {
  const [searchParams] = useSearchParams();
  const { shopSlug, currentShop } = useShopContext();
  const { customer, signUp, logIn } = useShopAccount();
  const [form, setForm] = useState({ name: '', email: searchParams.get('email') || '', password: '' });
  const [error, setError] = useState('');
  const [hasAccount, setHasAccount] = useState(''); // the server's message, when signing up with a known email
  const [saving, setSaving] = useState(false);

  const next = NEXT_PAGES.includes(searchParams.get('next')) ? searchParams.get('next') : '';
  const signingUp = mode === 'signup' && !hasAccount;
  const shopName = currentShop?.shop_name || 'this shop';

  // Logged in (just now, or already): on to where they were going, in this same shop.
  if (customer) return <Navigate to={shopPath(shopSlug, next)} replace />;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (signingUp && form.password.length < 8) {
      setError('Your password needs at least 8 characters.');
      return;
    }

    setSaving(true);
    const { name, email, password } = form;
    const result = signingUp ? await signUp({ name, email, password }) : await logIn({ email, password });
    if (result.success) return; // the page moves on by itself

    setSaving(false);
    if (result.code === 'ACCOUNT_EXISTS') {
      setHasAccount(result.message);
      setForm({ ...form, password: '' });
    } else {
      setError(result.message);
    }
  };

  const otherPage = (page) => `${shopPath(shopSlug, page)}${next ? `?next=${next}` : ''}`;
  const linkClass = 'font-bold text-zinc-900 underline underline-offset-4 hover:text-cinematic-dark';

  return (
    <div className="min-h-screen bg-zinc-50 font-cinematic text-zinc-900" style={brandStyle(currentShop)}>
      <nav className="bg-white border-b border-zinc-100">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-4 h-20 flex items-center">
          <Link
            to={shopPath(shopSlug)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-zinc-500 hover:text-cinematic-dark transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Shop
          </Link>
        </div>
      </nav>

      <main className="max-w-md mx-auto px-6 py-10 sm:py-20">
        {currentShop?.shop_logo_url && (
          <img
            src={currentShop.shop_logo_url}
            alt=""
            className="w-14 h-14 rounded-full object-cover border border-zinc-200 mb-6"
          />
        )}
        <h1 className="text-3xl font-black tracking-tight">
          {signingUp ? `Create an account at ${shopName}` : `Log in to ${shopName}`}
        </h1>
        <p className="text-zinc-500 mt-3 mb-8">
          {hasAccount ||
            (signingUp
              ? 'Keep your orders and delivery details for next time. You never need an account to buy.'
              : 'Use the email and password of your BuyTree account.')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {signingUp && (
            <Field label="Full name" id="name" autoComplete="name" value={form.name} onChange={handleChange} required />
          )}
          <Field label="Email" id="email" type="email" autoComplete="email" value={form.email} onChange={handleChange} required />
          <Field
            label="Password"
            id="password"
            type="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            value={form.password}
            onChange={handleChange}
            required
          />

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full px-8 py-4 bg-zinc-900 text-white font-black uppercase tracking-widest text-xs hover:bg-cinematic-dark transition-colors disabled:opacity-50"
          >
            {saving ? 'Please wait...' : signingUp ? 'Create account' : 'Log in'}
          </button>
        </form>

        <div className="mt-8 space-y-3 text-sm text-zinc-500">
          {signingUp ? (
            <p>Already have an account? <Link to={otherPage('/login')} className={linkClass}>Log in</Link></p>
          ) : (
            <>
              <p>
                <Link to={`/forgot-password?shop=${encodeURIComponent(shopSlug)}`} className={linkClass}>
                  Forgot your password?
                </Link>
              </p>
              {!hasAccount && (
                <p>New here? <Link to={otherPage('/signup')} className={linkClass}>Create an account</Link></p>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
