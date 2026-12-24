import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { cartService } from '../services/api';
import { useShopAccount } from './ShopAccountContext';
import { useShopContext } from './ShopContext';
import { readShopData, writeShopData } from '../utils/shopScope';

const CartContext = createContext();
const NO_ITEMS = [];

const readGuestCart = (shopSlug) => readShopData(shopSlug, 'cart', []);
const writeGuestCart = (shopSlug, items) => writeShopData(shopSlug, 'cart', items);

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}

// The cart of the shop in scope. Each shop has its own, and adding at one never touches
// another's. Guests' carts live in this browser; the carts of buyers signed in at the shop
// are on the server.
export function CartProvider({ children }) {
  const { shopSlug } = useShopContext();
  const { customer } = useShopAccount();
  const userId = customer?.id ?? null;
  const isGuest = userId === null;

  // Which cart the loaded items belong to. Items of any other cart are never shown.
  const scope = shopSlug ? `${shopSlug}|${userId ?? 'guest'}` : null;
  const [loaded, setLoaded] = useState({ scope: null, items: NO_ITEMS });
  const updateTimers = useRef({});
  const guestCartMove = useRef(null);

  const isLoaded = scope !== null && loaded.scope === scope;
  const cartItems = isLoaded ? loaded.items : NO_ITEMS;

  // Change the items shown, unless the buyer has moved to another cart meanwhile.
  const changeItems = (change) =>
    setLoaded((prev) => (prev.scope === scope ? { scope, items: change(prev.items) } : prev));

  const fetchItems = async () => (await cartService.getCart(shopSlug)).data.items || [];

  useEffect(() => {
    if (!scope) return undefined;
    let stale = false;

    const load = async () => {
      if (isGuest) return readGuestCart(shopSlug);

      // Just signed in: move what they had put in this shop's cart as a guest.
      const guestItems = readGuestCart(shopSlug);
      if (guestItems.length > 0) {
        writeGuestCart(shopSlug, []);
        guestCartMove.current = (async () => {
          const notMoved = [];
          for (const item of guestItems) {
            try {
              await cartService.addToCart(shopSlug, item.product_id, item.quantity);
            } catch (error) {
              console.error(`Could not move ${item.name} to the signed-in cart:`, error);
              if (!error.response) notMoved.push(item); // no connection: try again next time
            }
          }
          if (notMoved.length > 0) writeGuestCart(shopSlug, notMoved);
        })();
      }
      await guestCartMove.current; // may have been started by an earlier run of this effect
      return fetchItems();
    };

    load()
      .catch((error) => {
        console.error('Failed to load cart:', error);
        return NO_ITEMS;
      })
      .then((items) => {
        if (!stale) setLoaded({ scope, items });
      });

    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scope covers shopSlug and userId
  }, [scope]);

  /**
   * Add a product of the shop in scope. `productData` holds the fields the server returns
   * for a cart item, so guests' items look the same as signed-in buyers'.
   */
  const addToCart = async (productId, quantity, productData) => {
    try {
      if (!isGuest) {
        await cartService.addToCart(shopSlug, productId, quantity);
        const items = await fetchItems();
        changeItems(() => items);
        return { success: true };
      }

      const items = readGuestCart(shopSlug);
      const existing = items.find((item) => item.product_id === productId);
      const wanted = (existing?.quantity || 0) + quantity;
      const available = productData.quantity_available;
      if (wanted > available) {
        return {
          success: false,
          error: existing
            ? `Only ${available} available, and you already have ${existing.quantity} in your cart.`
            : `Only ${available} available.`,
        };
      }

      const line = { product_id: productId, ...productData, quantity: wanted };
      const next = existing ? items.map((item) => (item === existing ? line : item)) : [...items, line];
      writeGuestCart(shopSlug, next);
      changeItems(() => next);
      return { success: true };
    } catch (error) {
      console.error('Failed to add to cart:', error);
      return { success: false, error: error.response?.data?.message || 'Failed to add to cart' };
    }
  };

  const updateQuantity = (productId, quantity) => {
    const setQuantity = (items) =>
      items.map((item) => (item.product_id === productId ? { ...item, quantity } : item));

    changeItems(setQuantity); // show it right away
    if (isGuest) {
      writeGuestCart(shopSlug, setQuantity(readGuestCart(shopSlug)));
      return;
    }

    // Save once the buyer stops tapping + and −.
    clearTimeout(updateTimers.current[productId]);
    updateTimers.current[productId] = setTimeout(async () => {
      try {
        await cartService.updateCartItem(shopSlug, productId, quantity);
      } catch (error) {
        console.error('Failed to update quantity:', error);
        const items = await fetchItems().catch(() => null);
        if (items) changeItems(() => items);
      }
    }, 800);
  };

  const removeFromCart = async (productId) => {
    const without = (items) => items.filter((item) => item.product_id !== productId);

    changeItems(without);
    if (isGuest) {
      writeGuestCart(shopSlug, without(readGuestCart(shopSlug)));
      return;
    }

    clearTimeout(updateTimers.current[productId]);
    try {
      await cartService.removeFromCart(shopSlug, productId);
    } catch (error) {
      console.error('Failed to remove from cart:', error);
      const items = await fetchItems().catch(() => null);
      if (items) changeItems(() => items);
    }
  };

  const value = {
    cartItems,
    loading: scope !== null && !isLoaded,
    itemCount: cartItems.length, // different products, not total quantity
    cartTotal: cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    addToCart,
    updateQuantity,
    removeFromCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
