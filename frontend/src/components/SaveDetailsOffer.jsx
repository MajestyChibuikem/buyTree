import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useShopAccount } from '../context/ShopAccountContext';
import { isDemoActive } from '../demo/storage';
import { isOrderFromThisBrowser } from '../utils/shopScope';

// Shown on the order page to a guest who just paid: choose a password and the order and
// delivery details are kept for next time. Everything else is known from the order.
// Only in the browser that placed the order, not to anyone holding the tracking link.
export default function SaveDetailsOffer({ shopSlug, order, trackingToken }) {
  const { customer, signUp, logIn } = useShopAccount();
  const [offered] = useState(
    () => !customer && !isDemoActive() && !order.saved_to_account && isOrderFromThisBrowser(shopSlug, trackingToken)
  );
  const [hasAccount, setHasAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!offered) return null;

  if (saved) {
    return (
      <div className="bg-zinc-50 border border-zinc-200 p-5 sm:p-8" role="status">
        <h2 className="text-lg font-black tracking-tight text-zinc-900">Saved for next time</h2>
        <p className="text-sm text-zinc-500 mt-2">
          You're logged in at {order.shop_name}. This order is in your account, and your delivery details will be
          filled in when you buy again.
        </p>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!hasAccount && password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }

    setSaving(true);
    const result = hasAccount
      ? await logIn({ email: order.buyer_email, password, trackingToken })
      : await signUp({ password, trackingToken });
    setSaving(false);

    if (result.success) {
      setSaved(true);
    } else if (result.code === 'ACCOUNT_EXISTS') {
      setHasAccount(true);
      setPassword('');
      setNotice(result.message);
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="bg-zinc-50 border border-zinc-200 p-5 sm:p-8">
      <h2 className="text-lg font-black tracking-tight text-zinc-900">Save your details for next time</h2>
      <p className="text-sm text-zinc-500 mt-2 max-w-lg">
        {notice || (
          <>
            Choose a password to keep this order and your delivery details under{' '}
            <span className="font-bold text-zinc-900 [overflow-wrap:anywhere]">{order.buyer_email}</span>. It's optional: you never
            need an account to buy.
          </>
        )}
      </p>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col sm:flex-row gap-3 max-w-lg">
        {/* So password managers file the password under the right email */}
        <input type="email" autoComplete="username" value={order.buyer_email} readOnly hidden />
        <input
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError('');
          }}
          autoComplete={hasAccount ? 'current-password' : 'new-password'}
          aria-label={hasAccount ? 'Your BuyTree password' : 'Choose a password'}
          placeholder={hasAccount ? 'Your BuyTree password' : 'Choose a password'}
          className="flex-1 min-w-0 bg-white border border-zinc-300 px-4 py-3 text-base text-zinc-900 focus:outline-none focus:border-zinc-900"
          required
        />
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3.5 bg-zinc-900 text-white font-black uppercase tracking-widest text-xs hover:bg-cinematic-dark transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving...' : hasAccount ? 'Log in' : 'Save'}
        </button>
      </form>

      {error && <p role="alert" className="text-sm text-red-600 mt-3">{error}</p>}
      {hasAccount && (
        <Link
          to={`/forgot-password?shop=${encodeURIComponent(shopSlug)}`}
          className="inline-block text-sm text-zinc-500 underline underline-offset-4 mt-4 hover:text-zinc-900"
        >
          Forgot your password?
        </Link>
      )}
    </div>
  );
}
