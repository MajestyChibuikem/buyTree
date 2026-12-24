// Every shop is walled off from the others: its own pages, and its own cart, delivery
// details and recent orders in the buyer's browser. All of that goes through here, so
// giving a shop its own domain later means changing the address in one place.

/** Address of a page inside a shop, e.g. shopPath('ada-styles', '/cart'). */
export const shopPath = (shopSlug, page = '') => `/shop/${shopSlug}${page}`;

/** The shop a path belongs to, or null outside any shop. */
export const shopSlugFromPath = (pathname) => {
  const match = pathname.match(/^\/shop\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
};

const storageKey = (shopSlug, name) => `buytree:${shopSlug}:${name}`;

export const readShopData = (shopSlug, name, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey(shopSlug, name))) ?? fallback;
  } catch {
    return fallback;
  }
};

export const writeShopData = (shopSlug, name, value) => {
  try {
    localStorage.setItem(storageKey(shopSlug, name), JSON.stringify(value));
  } catch (error) {
    console.error(`Failed to save ${name}:`, error);
  }
};

/** Remember an order placed in this browser, so a guest can find it again in that shop. */
export const rememberOrder = (shopSlug, trackingToken) => {
  const tokens = readShopData(shopSlug, 'orders', []);
  if (!tokens.includes(trackingToken)) {
    writeShopData(shopSlug, 'orders', [trackingToken, ...tokens].slice(0, 20));
  }
};
