import { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { sellerService } from '../services/api';
import { shopSlugFromPath } from '../utils/shopScope';

const ShopContext = createContext();

export const useShopContext = () => {
  const context = useContext(ShopContext);
  if (!context) {
    throw new Error('useShopContext must be used within ShopContextProvider');
  }
  return context;
};

// The shop in scope is whichever one the address says, and nothing else. It is never
// remembered from an earlier page, so a buyer can't end up in the wrong shop.
export const ShopContextProvider = ({ children }) => {
  const { pathname } = useLocation();
  const shopSlug = shopSlugFromPath(pathname);
  const [shop, setShop] = useState(null);

  useEffect(() => {
    if (!shopSlug) return undefined;
    let stale = false;
    sellerService
      .getSellerBySlug(shopSlug)
      .then((response) => {
        if (!stale) setShop(response.data.seller);
      })
      .catch((error) => console.error('Error fetching shop:', error));
    return () => {
      stale = true;
    };
  }, [shopSlug]);

  const currentShop = shopSlug && shop?.shop_slug === shopSlug ? shop : null;

  return <ShopContext.Provider value={{ shopSlug, currentShop }}>{children}</ShopContext.Provider>;
};
