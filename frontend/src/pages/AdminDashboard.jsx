import { Link } from 'react-router-dom';
import { DataList, LoadError, Loading, PageHero, Section, StatRow, StatusPill } from '../components/dashboard/DashboardUI';
import useAdminData from '../hooks/useAdminData';
import CinematicDashboardLayout from '../layouts/CinematicDashboardLayout';
import { adminService } from '../services/api';
import { formatDate, formatPrice } from '../utils/format';

const RECENT_ORDERS = [
  { label: 'Order', width: '1.6fr', wide: true, render: (o) => <span className="font-mono text-zinc-500 break-all">#{o.order_number}</span> },
  { label: 'Buyer', render: (o) => <span className="font-bold text-zinc-900">{o.buyer_name}</span> },
  { label: 'Shop', render: (o) => o.shop_name },
  { label: 'Amount', render: (o) => <span className="font-black text-zinc-900 text-base">{formatPrice(o.total_amount)}</span> },
  { label: 'Status', width: '1.2fr', render: (o) => <StatusPill status={o.status} /> },
  { label: 'Date', render: (o) => formatDate(o.created_at) },
];

const count = (value) => parseInt(value || 0, 10);

export default function AdminDashboard() {
  const { data, error, loading, reload } = useAdminData(adminService.getDashboard);
  const pendingSellers = count(data?.sellers?.pending_sellers);
  const openDisputes = count(data?.disputes?.pending_disputes);

  return (
    <CinematicDashboardLayout area="admin">
      <PageHero eyebrow="Total sales on BuyTree" title={data ? formatPrice(data.orders.total_revenue, { whole: true }) : 'Overview'} />

      {loading ? <Loading /> : error ? <LoadError message={error} onRetry={reload} /> : (
        <>
          {(pendingSellers > 0 || openDisputes > 0) && (
            <div className="py-8 border-b border-zinc-200 flex flex-wrap items-center gap-x-8 gap-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-yellow-700">Needs you</p>
              {pendingSellers > 0 && (
                <Link to="/admin/sellers?status=pending" className="font-bold text-zinc-900 hover:text-cinematic-dark transition-colors">
                  {pendingSellers} {pendingSellers === 1 ? 'seller' : 'sellers'} waiting for approval →
                </Link>
              )}
              {openDisputes > 0 && (
                <span className="font-bold text-zinc-900">{openDisputes} open {openDisputes === 1 ? 'dispute' : 'disputes'}</span>
              )}
            </div>
          )}

          <StatRow
            stats={[
              { label: "BuyTree's 5%", value: formatPrice(data.orders.total_commission), note: `${formatPrice(data.orders.commission_this_month)} in the last 30 days, before Paystack's charges` },
              { label: 'Paid orders', value: count(data.orders.total_orders), note: `${count(data.orders.orders_this_month)} in the last 30 days` },
              { label: 'Sellers', value: count(data.sellers.total_sellers), note: `${count(data.sellers.approved_sellers)} approved, ${pendingSellers} waiting` },
              { label: 'Buyers with accounts', value: count(data.users.total_users), note: `${count(data.users.new_users_this_month)} new in the last 30 days` },
            ]}
          />

          <Section
            title="Recent orders"
            action={(
              <Link to="/admin/orders" className="text-cinematic-dark font-bold tracking-widest uppercase text-xs hover:opacity-70 transition-opacity">
                All orders →
              </Link>
            )}
          >
            <DataList columns={RECENT_ORDERS} rows={data.recentOrders} empty="No orders yet" />
          </Section>
        </>
      )}
    </CinematicDashboardLayout>
  );
}
