// The statuses an order moves through, named and coloured the same way everywhere.
// They match the ones the backend stores.
const STATUSES = {
  pending: { label: 'Pending', pill: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  processing: { label: 'Processing', pill: 'bg-blue-50 text-blue-700 border-blue-200' },
  ready_for_pickup: { label: 'Ready for Pickup', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  in_transit: { label: 'In Transit', pill: 'bg-purple-50 text-purple-700 border-purple-200' },
  delivered: { label: 'Delivered', pill: 'bg-cinematic-dark/10 text-cinematic-dark border-cinematic-dark/20' },
  cancelled: { label: 'Cancelled', pill: 'bg-red-50 text-red-700 border-red-200' },
};

const FLOW = ['pending', 'processing', 'ready_for_pickup', 'in_transit', 'delivered'];

export const ORDER_STATUSES = Object.keys(STATUSES);

export const statusLabel = (status) => STATUSES[status]?.label || status;
export const statusPill = (status) => STATUSES[status]?.pill || 'bg-zinc-100 text-zinc-600 border-zinc-200';

/** The status a seller can move an order to next, or null at the end of the line. */
export const nextStatus = (status) => (FLOW.includes(status) && FLOW[FLOW.indexOf(status) + 1]) || null;

/** The five steps of an order, for a progress bar. */
export function orderSteps(status) {
  const current = FLOW.indexOf(status);
  return FLOW.map((key, index) => ({ key, label: STATUSES[key].label, done: index <= current }));
}
