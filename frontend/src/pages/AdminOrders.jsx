import { useState } from 'react';
import { DataList, LoadError, Loading, PageHero, Pager, Pill, SearchField, SelectField, StatusPill, TwoLines } from '../components/dashboard/DashboardUI';
import useAdminData from '../hooks/useAdminData';
import CinematicDashboardLayout from '../layouts/CinematicDashboardLayout';
import { adminService } from '../services/api';
import { formatDate, formatPrice } from '../utils/format';
import { ORDER_STATUSES, statusLabel } from '../utils/orderStatus';

const PAYMENT_PILLS = {
  paid: 'border-cinematic-dark/20 bg-cinematic-dark/10 text-cinematic-dark',
  pending: 'border-yellow-200 bg-yellow-50 text-yellow-700',
  failed: 'border-red-200 bg-red-50 text-red-700',
};

/** Paystack splits most payments; when it couldn't, BuyTree owes the seller their share. */
const payoutNote = (order) => {
  if (order.payment_status !== 'paid') return null;
  return order.payout_status === 'pending' ? `Owed to seller: ${formatPrice(order.seller_amount)}` : 'Paid out by Paystack';
};

const COLUMNS = [
  { label: 'Order', width: '1.5fr', wide: true, render: (o) => <TwoLines main={<span className="font-mono text-sm break-all">#{o.order_number}</span>} sub={formatDate(o.created_at)} /> },
  { label: 'Buyer', width: '1.4fr', render: (o) => <TwoLines main={o.buyer_name} sub={o.buyer_email} /> },
  { label: 'Shop', width: '1.1fr', render: (o) => <TwoLines main={o.shop_name} sub={`/${o.shop_slug}`} /> },
  { label: 'Amount', width: '1.3fr', render: (o) => <TwoLines main={formatPrice(o.total_amount)} sub={payoutNote(o)} /> },
  { label: "BuyTree's 5%", render: (o) => <span className="font-bold text-cinematic-dark">{formatPrice(o.platform_fee)}</span> },
  { label: 'Payment', width: '0.9fr', render: (o) => <Pill className={PAYMENT_PILLS[o.payment_status] || 'border-zinc-200 bg-zinc-100 text-zinc-600'}>{o.payment_status}</Pill> },
  { label: 'Status', width: 'minmax(9.5rem, 1.4fr)', render: (o) => <StatusPill status={o.status} /> },
];

const STATUS_OPTIONS = [['all', 'All orders'], ...ORDER_STATUSES.map((status) => [status, statusLabel(status)])];

export default function AdminOrders() {
  const [filters, setFilters] = useState({ status: 'all', search: '', page: 1, limit: 20 });
  const { data, error, loading, reload } = useAdminData(adminService.getOrders, filters);
  const filterBy = (change) => setFilters({ ...filters, ...change, page: 1 });

  return (
    <CinematicDashboardLayout area="admin">
      <PageHero eyebrow="Every shop" title="Orders" />
      <div className="py-8 grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-x-8 gap-y-4">
        <SelectField label="Status" value={filters.status} onChange={(status) => filterBy({ status })} options={STATUS_OPTIONS} />
        <SearchField placeholder="Search by order number or buyer email" value={filters.search} onChange={(search) => filterBy({ search })} />
      </div>
      {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : (
        <div className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <DataList columns={COLUMNS} rows={data.orders} empty="No orders found" />
          <Pager pagination={data.pagination} noun="orders" onPage={(page) => setFilters({ ...filters, page })} />
        </div>
      )}
    </CinematicDashboardLayout>
  );
}
