import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useShopAccount } from '../context/ShopAccountContext';
import { useShopContext } from '../context/ShopContext';
import { shopPath } from '../utils/shopScope';

const linkClass =
  'hidden sm:block text-xs font-bold tracking-widest uppercase transition-colors text-zinc-500 hover:text-zinc-900';

// Who is here, in a shop page's top bar: the buyer signed in at this shop, and a way
// back to the dashboard for the shop's own seller. Visitors see nothing.
export default function ShopNavAccount() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { shopSlug } = useShopContext();
  const { customer } = useShopAccount();

  return (
    <>
      {customer && (
        <button onClick={() => navigate(shopPath(shopSlug, '/orders'))} className={linkClass}>
          {customer.firstName || 'My orders'}
        </button>
      )}
      {user?.seller?.shop_slug === shopSlug && (
        <button onClick={() => navigate('/seller/dashboard')} className={linkClass}>
          Dashboard
        </button>
      )}
    </>
  );
}
