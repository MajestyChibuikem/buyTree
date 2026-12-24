import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { clearRequestCache, shopAccountService } from '../services/api';
import { useShopContext } from './ShopContext';
import {
  forgetOrder,
  readShopData,
  removeShopData,
  SHOP_SIGNED_OUT_EVENT,
  writeShopData,
} from '../utils/shopScope';

const ShopAccountContext = createContext(null);

export const useShopAccount = () => {
  const context = useContext(ShopAccountContext);
  if (!context) {
    throw new Error('useShopAccount must be used within a ShopAccountProvider');
  }
  return context;
};

// A buyer's login at the shop in scope. Optional: nothing about buying needs it. The same
// email and password work at every shop, but logging in here logs in nowhere else.
// Sellers' and admins' logins are separate (AuthContext).
export function ShopAccountProvider({ children }) {
  const { shopSlug } = useShopContext();
  const [version, reload] = useReducer((n) => n + 1, 0);

  const session = useMemo(
    () => (shopSlug ? readShopData(shopSlug, 'session', null) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version means "read it again"
    [shopSlug, version]
  );
  const token = session?.token ?? null;

  // Signed out because the login expired, or changed in another tab.
  useEffect(() => {
    window.addEventListener(SHOP_SIGNED_OUT_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(SHOP_SIGNED_OUT_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  // Check the saved login, and pick up details from orders placed since.
  useEffect(() => {
    if (!token) return undefined;
    let stale = false;
    shopAccountService
      .getMe(shopSlug)
      .then((response) => {
        if (stale) return;
        writeShopData(shopSlug, 'session', { token, customer: response.data.customer });
        reload();
      })
      .catch((error) => {
        if (error.response?.status !== 401) console.error('Could not refresh the account:', error);
      });
    return () => {
      stale = true;
    };
  }, [shopSlug, token]);

  // With a trackingToken, the order placed as a guest is saved to the account too.
  const enter = async (request, details) => {
    try {
      const response = await request(shopSlug, details);
      writeShopData(shopSlug, 'session', response.data);
      if (details.trackingToken) forgetOrder(shopSlug, details.trackingToken);
      clearRequestCache();
      reload();
      return { success: true };
    } catch (error) {
      const { message, code } = error.response?.data || {};
      return { success: false, code, message: message || 'Something went wrong. Please try again.' };
    }
  };

  const logOut = () => {
    removeShopData(shopSlug, 'session');
    removeShopData(shopSlug, 'delivery'); // may have been filled in from the account
    clearRequestCache();
    reload();
  };

  const value = {
    customer: session?.customer ?? null,
    signUp: (details) => enter(shopAccountService.signUp, details),
    logIn: (details) => enter(shopAccountService.logIn, details),
    logOut,
  };

  return <ShopAccountContext.Provider value={value}>{children}</ShopAccountContext.Provider>;
}
