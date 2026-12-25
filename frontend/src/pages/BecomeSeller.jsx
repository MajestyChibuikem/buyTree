import { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CinematicAuthLayout from '../layouts/CinematicAuthLayout';
import { sellerService } from '../services/api';
import { portalHome, STORE_SETUP_PATH } from '../utils/portalHome';

// Available categories based on strategy
const CATEGORIES = [
  'Fashion & Apparel',
  'Electronics & Gadgets',
  'Books & Stationery',
  'Food & Snacks',
  'Beauty & Personal Care',
  'Sports & Fitness',
  'Home & Living',
  'Art & Crafts',
];

const label = 'block text-sm font-medium text-zinc-300 mb-1.5';
const hint = 'mt-2 text-xs text-zinc-500';
const input =
  'w-full px-4 py-3 bg-zinc-900 border border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-cinematic-light focus:border-transparent text-white placeholder-zinc-600 transition-all';

export default function BecomeSeller() {
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();

  const [formData, setFormData] = useState({
    shopName: '',
    categories: [],
    bankCode: '',
    accountNumber: '',
  });
  const [banks, setBanks] = useState([]);
  const [accountName, setAccountName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingBanks, setLoadingBanks] = useState(true);

  // Fetch banks on mount
  useEffect(() => {
    const fetchBanks = async () => {
      try {
        const response = await sellerService.getBanks();
        setBanks(response.data.banks);
      } catch (err) {
        setError('Failed to load banks. Please refresh the page.');
      } finally {
        setLoadingBanks(false);
      }
    };

    fetchBanks();
  }, []);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError('');
  };

  const handleCategoryToggle = (category) => {
    setFormData((prev) => {
      const categories = prev.categories.includes(category)
        ? prev.categories.filter((c) => c !== category)
        : [...prev.categories, category];

      return { ...prev, categories };
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validation
    if (!formData.shopName) {
      setError('Please enter a shop name');
      return;
    }

    if (formData.categories.length === 0) {
      setError('Please select at least 1 category');
      return;
    }

    if (formData.categories.length > 3) {
      setError('You can only select up to 3 categories');
      return;
    }

    if (!formData.bankCode || !formData.accountNumber) {
      setError('Please select a bank and enter your account number');
      return;
    }

    if (formData.accountNumber.length !== 10) {
      setError('Account number must be 10 digits');
      return;
    }

    setLoading(true);

    try {
      const response = await sellerService.registerSeller(formData);
      setAccountName(response.data.accountName);
      await refreshUser();

      // Show success and redirect
      setTimeout(() => {
        navigate('/seller/dashboard');
      }, 2000);
    } catch (err) {
      // The store may exist already, made in another tab. This then opens its dashboard.
      await refreshUser();
      setError(err.response?.data?.message || 'Could not create your store. Please try again.');
      setLoading(false);
    }
  };

  // Stay for the success message when the store was created just now
  const home = portalHome(user);
  if (home !== STORE_SETUP_PATH && !accountName) return <Navigate to={home} replace />;

  return (
    <CinematicAuthLayout
      title="Open your doors."
      subtitle="One last step. Your dashboard opens as soon as your store is created."
      imageSrc="https://images.unsplash.com/photo-1556740738-b6a63e27c4df?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
    >
      <div className="mb-10">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-4xl font-bold text-white">Set up your store</h2>
          <button type="button" onClick={logout} className="shrink-0 py-2 text-sm text-zinc-400 hover:text-white transition-colors">
            Log out
          </button>
        </div>
        <p className="mt-3 text-zinc-400 lg:hidden">Your dashboard opens as soon as your store is created.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div>
          <label htmlFor="shopName" className={label}>Shop name</label>
          <input
            id="shopName"
            name="shopName"
            type="text"
            required
            className={input}
            placeholder="e.g. Ada Styles"
            value={formData.shopName}
            onChange={handleChange}
          />
          <p className={hint}>This is the name your customers see.</p>
        </div>

        <fieldset>
          <legend className={label}>What do you sell?</legend>
          <div className="grid grid-cols-2 gap-3">
            {CATEGORIES.map((category) => {
              const selected = formData.categories.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selected}
                  disabled={!selected && formData.categories.length >= 3}
                  onClick={() => handleCategoryToggle(category)}
                  className={`px-3 py-3 text-sm font-medium rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    selected
                      ? 'border-cinematic-light bg-cinematic-light/10 text-cinematic-light'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 enabled:hover:border-zinc-600'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
          <p className={hint}>Choose up to 3. {formData.categories.length} selected.</p>
        </fieldset>

        <div className="pt-8 border-t border-zinc-800 space-y-6">
          <div>
            <h3 className="text-xl font-bold text-white">Where should we pay you?</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              You keep 95% of every sale. Paystack sends it straight to this account, normally the next working day.
              BuyTree's 5% covers Paystack's charges.
            </p>
          </div>

          <div>
            <label htmlFor="bankCode" className={label}>Bank</label>
            <select
              id="bankCode"
              name="bankCode"
              required
              className={input}
              value={formData.bankCode}
              onChange={handleChange}
              disabled={loadingBanks}
            >
              <option value="">{loadingBanks ? 'Loading banks...' : 'Select your bank'}</option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>{bank.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="accountNumber" className={label}>Account number</label>
            <input
              id="accountNumber"
              name="accountNumber"
              type="text"
              inputMode="numeric"
              required
              maxLength="10"
              className={input}
              placeholder="0123456789"
              value={formData.accountNumber}
              onChange={handleChange}
            />
            <p className={hint}>We check this with Paystack before your store opens.</p>
          </div>
        </div>

        {/* Next to the button, where the seller is looking when they press it */}
        {accountName && (
          <div role="status" className="rounded-lg border border-cinematic-light/40 bg-cinematic-light/10 p-4 text-sm text-cinematic-light">
            <p>Your store is open. Payments will go to:</p>
            <p className="mt-1 text-lg font-bold text-white">{accountName}</p>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-sm text-red-400">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading || loadingBanks || accountName}
          className="w-full py-3.5 px-4 bg-cinematic-light hover:bg-cinematic-light/90 text-zinc-950 font-bold rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-cinematic-light focus:ring-offset-2 focus:ring-offset-zinc-950 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {accountName ? 'Opening your dashboard...' : loading ? 'Checking your account...' : 'Create store'}
        </button>
      </form>
    </CinematicAuthLayout>
  );
}
