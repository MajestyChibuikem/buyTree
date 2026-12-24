// Demo mode lives entirely in the visitor's browser. Its state is one JSON
// document in localStorage, and a flag says whether the app is in demo mode.
// While the flag is set, services/api.js routes every request to demo/demoApi.js
// instead of the real backend, so the real pages run unchanged.

import { productCache, shopCache } from '../utils/cache';
import { removeShopData } from '../utils/shopScope';

const STATE_KEY = 'buytree_demo_state_v1';
const ACTIVE_KEY = 'buytree_demo_active';
const BACKUP_KEY = 'buytree_demo_session_backup';

export const DEMO_TOKEN = 'buytree-demo-session';

// Fired on window whenever demo data changes, so open pages can refetch.
export const DATA_CHANGED_EVENT = 'buytree:data-changed';
// Fired for things worth telling the visitor about (new order, delivery, review).
export const DEMO_NOTICE_EVENT = 'buytree:demo-notice';

export const isDemoActive = () => {
  try {
    return localStorage.getItem(ACTIVE_KEY) === '1';
  } catch {
    return false;
  }
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (error) {
    // Almost always the storage quota (uploaded photos are kept as data URLs).
    const err = new Error('Your browser is out of space for the demo. Try smaller photos, or reset the demo.');
    err.cause = error;
    throw err;
  }
}

// Read, change and write the state in one step. Returns whatever fn returns.
export function updateState(fn) {
  const state = loadState();
  if (!state) throw new Error('The demo shop has not been set up.');
  const result = fn(state);
  saveState(state);
  return result;
}

export function nextId(state) {
  state.seq = (state.seq || 0) + 1;
  return state.seq;
}

let clearRequestCache = () => {};
// services/api.js registers its GET cache here, so demo changes show up at once.
export function registerRequestCache(clear) {
  clearRequestCache = clear;
}

export function announceDataChanged() {
  clearRequestCache();
  productCache.clearAll();
  shopCache.clearAll();
  window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
}

export function announceNotice(notice) {
  window.dispatchEvent(new CustomEvent(DEMO_NOTICE_EVENT, { detail: notice }));
}

export function demoUser(state) {
  return {
    id: 'demo-seller',
    email: 'you@demo.buytree.app',
    firstName: state.owner.firstName,
    lastName: '',
    phone: null,
    role: 'seller',
    seller: {
      id: state.shop.id,
      shop_name: state.shop.shop_name,
      shop_slug: state.shop.shop_slug,
      is_verified: true,
    },
  };
}

function signIn(state) {
  const token = localStorage.getItem('token');
  // Keep a real session (if someone signed in tries the demo) to put back on exit.
  if (token && token !== DEMO_TOKEN) {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ token, user: localStorage.getItem('user') }));
  }
  localStorage.setItem(ACTIVE_KEY, '1');
  localStorage.setItem('token', DEMO_TOKEN);
  localStorage.setItem('user', JSON.stringify(demoUser(state)));
  clearRequestCache();
  productCache.clearAll();
  shopCache.clearAll();
}

// What the visitor did as a buyer in an earlier demo shop, which may have had the same name.
const clearBuyerData = (state) => {
  if (!state) return;
  ['cart', 'delivery', 'orders'].forEach((name) => removeShopData(state.shop.shop_slug, name));
};

export function startDemo(state) {
  clearBuyerData(state);
  saveState(state);
  signIn(state);
}

export function resumeDemo() {
  const state = loadState();
  if (!state) return false;
  signIn(state);
  return true;
}

// Leave demo mode. The demo shop is kept (so "Continue" works) unless discard is set.
export function exitDemo({ discard = false } = {}) {
  localStorage.removeItem(ACTIVE_KEY);
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (discard) {
    clearBuyerData(loadState());
    localStorage.removeItem(STATE_KEY);
  }

  const backup = localStorage.getItem(BACKUP_KEY);
  if (backup) {
    try {
      const { token, user } = JSON.parse(backup);
      if (token) localStorage.setItem('token', token);
      if (user) localStorage.setItem('user', user);
    } catch {
      // A broken backup just means the visitor signs in again.
    }
    localStorage.removeItem(BACKUP_KEY);
  }
  clearRequestCache();
  productCache.clearAll();
  shopCache.clearAll();
}
