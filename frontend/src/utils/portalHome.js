export const STORE_SETUP_PATH = '/become-seller';

// Where someone signed in to BuyTree's own site belongs. A new seller has an
// account before they have a store, so go by the store and not by the role.
export function portalHome(user) {
  if (user?.role === 'admin') return '/admin/dashboard';
  return user?.seller ? '/seller/dashboard' : STORE_SETUP_PATH;
}
