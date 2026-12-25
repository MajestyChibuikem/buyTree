export const formatPrice = (price, { whole = false } = {}) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
  }).format(price || 0);

export const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });

export const formatDay = (date) => new Date(date).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
