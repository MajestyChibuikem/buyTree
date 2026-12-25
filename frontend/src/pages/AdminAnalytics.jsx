import { useState } from 'react';
import { DataList, LoadError, Loading, PageHero, Section, SelectField, StatRow, TwoLines } from '../components/dashboard/DashboardUI';
import useAdminData from '../hooks/useAdminData';
import CinematicDashboardLayout from '../layouts/CinematicDashboardLayout';
import { adminService } from '../services/api';
import { formatDay, formatPrice } from '../utils/format';

const PERIODS = [
  ['7days', 'Last 7 days'],
  ['30days', 'Last 30 days'],
  ['90days', 'Last 90 days'],
  ['1year', 'Last year'],
];

const naira = (amount) => formatPrice(amount, { whole: true });
const add = (rows, field) => (rows || []).reduce((total, row) => total + parseFloat(row[field] || 0), 0);

const rank = { label: 'Rank', width: '0.4fr', render: (_, index) => <span className="text-2xl font-black text-zinc-300">{index + 1}</span> };
const money = (label, field) => ({ label, render: (row) => <span className="font-black text-zinc-900 text-base">{naira(row[field])}</span> });

const SELLERS = [
  rank,
  { label: 'Shop', width: '2fr', render: (s) => <TwoLines main={s.shop_name} sub={`/${s.shop_slug}`} /> },
  { label: 'Orders', width: '0.6fr', render: (s) => s.total_orders },
  money('Sales', 'total_revenue'),
  { label: "BuyTree's 5%", render: (s) => <span className="font-bold text-cinematic-dark">{naira(s.total_commission)}</span> },
];

const PRODUCTS = [
  {
    label: 'Product',
    width: '2fr',
    wide: true,
    render: (p) => (
      <div className="flex items-center gap-4">
        {p.image_urls?.[0]
          ? <img src={p.image_urls[0]} alt="" className="w-14 h-14 object-cover bg-zinc-100 shrink-0" />
          : <div className="w-14 h-14 bg-zinc-100 shrink-0" />}
        <TwoLines main={p.name} sub={p.shop_name} />
      </div>
    ),
  },
  { label: 'Sold', width: '0.6fr', render: (p) => p.units_sold },
  money('Sales', 'total_revenue'),
];

export default function AdminAnalytics() {
  const [period, setPeriod] = useState('30days');
  const { data, error, loading, reload } = useAdminData(adminService.getAnalytics, { period });

  const days = data?.dailyRevenue || [];
  const revenue = add(days, 'revenue');
  const orders = add(days, 'order_count');
  const busiest = Math.max(...days.map((day) => parseFloat(day.revenue)), 1);
  const categorySales = add(data?.categoryPerformance, 'revenue');

  const categories = [
    { label: 'Category', width: '2fr', wide: true, render: (c) => <span className="font-bold text-zinc-900 capitalize">{c.category}</span> },
    { label: 'Orders', width: '0.6fr', render: (c) => c.order_count },
    money('Sales', 'revenue'),
    { label: 'Share', width: '0.6fr', render: (c) => `${((parseFloat(c.revenue) / (categorySales || 1)) * 100).toFixed(1)}%` },
  ];

  return (
    <CinematicDashboardLayout area="admin">
      <PageHero eyebrow="Platform performance" title="Analytics">
        <div className="mt-10 max-w-xs">
          <SelectField label="Time period" value={period} onChange={setPeriod} options={PERIODS} />
        </div>
      </PageHero>

      {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : (
        <div className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <StatRow
            stats={[
              { label: 'Sales', value: naira(revenue), note: `${orders} paid ${orders === 1 ? 'order' : 'orders'}` },
              { label: "BuyTree's 5%", value: naira(add(days, 'commission')), note: "Before Paystack's charges" },
              { label: 'Average order', value: naira(orders ? revenue / orders : 0), note: 'Per paid order' },
            ]}
          />

          <Section title="Sales by day">
            {days.length === 0 ? <p className="text-zinc-500">No sales in this period.</p> : (
              <ul className="space-y-4 max-h-[420px] overflow-y-auto pr-2" data-lenis-prevent>
                {days.map((day) => (
                  <li key={day.date} className="grid grid-cols-[3.5rem_1fr_6rem] sm:grid-cols-[6rem_1fr_9rem] items-center gap-4 text-sm">
                    <span className="font-bold text-zinc-900">{formatDay(day.date)}</span>
                    <span className="h-3 bg-zinc-100 rounded-full overflow-hidden" aria-hidden="true">
                      <span className="block h-full bg-cinematic-dark" style={{ width: `${Math.max((day.revenue / busiest) * 100, 2)}%` }} />
                    </span>
                    <span className="text-right">
                      <span className="font-black text-zinc-900">{naira(day.revenue)}</span>
                      <span className="block text-xs text-zinc-500">{day.order_count} {Number(day.order_count) === 1 ? 'order' : 'orders'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Top sellers">
            <DataList columns={SELLERS} rows={data.topSellers} empty="No sales in this period" />
          </Section>
          <Section title="Categories">
            <DataList columns={categories} rows={data.categoryPerformance} rowKey={(row) => row.category} empty="No sales in this period" />
          </Section>
          <Section title="Top products">
            <DataList columns={PRODUCTS} rows={data.topProducts} empty="No sales in this period" />
          </Section>
        </div>
      )}
    </CinematicDashboardLayout>
  );
}
