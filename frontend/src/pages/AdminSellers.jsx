import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { DataList, LoadError, Loading, PageHero, Pager, Pill, SearchField, SelectField, TwoLines } from '../components/dashboard/DashboardUI';
import useAdminData from '../hooks/useAdminData';
import useEscapeKey from '../hooks/useEscapeKey';
import CinematicDashboardLayout from '../layouts/CinematicDashboardLayout';
import { adminService } from '../services/api';
import { formatPrice } from '../utils/format';

const STATUS_OPTIONS = [
  ['all', 'All sellers'],
  ['pending', 'Waiting for approval'],
  ['approved', 'Approved'],
  ['suspended', 'Suspended'],
];

const STATUS_PILLS = {
  approved: 'border-cinematic-dark/20 bg-cinematic-dark/10 text-cinematic-dark',
  pending: 'border-yellow-200 bg-yellow-50 text-yellow-700',
  suspended: 'border-red-200 bg-red-50 text-red-700',
};

/** What an admin can do to a seller in each state. */
const ACTIONS = {
  pending: [{ type: 'approve', label: 'Approve' }, { type: 'suspend', label: 'Reject' }],
  approved: [{ type: 'suspend', label: 'Suspend' }],
  suspended: [{ type: 'approve', label: 'Reinstate' }],
};

function ActionModal({ seller, action, onClose, onDone }) {
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const approving = action.type === 'approve';
  useEscapeKey(!saving, onClose);

  const submit = async (e) => {
    e.preventDefault();
    if (!approving && !notes.trim()) {
      setError('Please give a reason.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await (approving ? adminService.approveSeller : adminService.suspendSeller)(seller.id, notes.trim());
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'That did not save. Please try again.');
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 font-cinematic" role="dialog" aria-modal="true" aria-labelledby="seller-action">
      <div className="absolute inset-0 bg-zinc-900/60 backdrop-blur-md" onClick={() => !saving && onClose()} />
      <Motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-lg bg-white shadow-2xl p-6 sm:p-10"
      >
        <p className="text-zinc-500 text-xs font-bold uppercase tracking-[0.2em] mb-2">{action.label} seller</p>
        <h2 id="seller-action" className="text-3xl sm:text-4xl font-black tracking-tight text-cinematic-dark break-words">{seller.shop_name}</h2>
        <label className="block mt-8">
          <span className="text-sm text-zinc-500">{approving ? 'Notes (optional)' : 'Reason (required)'}</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            autoFocus
            className="mt-2 w-full bg-zinc-50 border-b-2 border-zinc-300 p-4 text-base sm:text-sm text-zinc-900 focus:outline-none focus:border-cinematic-dark transition-colors resize-none"
          />
        </label>
        {error && <p role="alert" className="mt-4 text-sm font-bold text-red-600">{error}</p>}
        <div className="mt-8 flex gap-4">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 py-4 border-2 border-zinc-900 text-zinc-900 font-bold uppercase tracking-widest text-xs hover:bg-zinc-50 transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`flex-1 py-4 text-white font-bold uppercase tracking-widest text-xs transition-colors disabled:opacity-50 ${approving ? 'bg-zinc-900 hover:bg-cinematic-dark' : 'bg-red-600 hover:bg-red-700'}`}
          >
            {saving ? 'Saving...' : action.label}
          </button>
        </div>
      </Motion.form>
    </div>,
    document.body
  );
}

export default function AdminSellers() {
  const [searchParams] = useSearchParams();
  const asked = searchParams.get('status');
  const [filters, setFilters] = useState({
    status: STATUS_OPTIONS.some(([key]) => key === asked) ? asked : 'all',
    search: '',
    page: 1,
    limit: 20,
  });
  const [open, setOpen] = useState(null); // { seller, action }
  const { data, error, loading, reload } = useAdminData(adminService.getSellers, filters);
  const filterBy = (change) => setFilters({ ...filters, ...change, page: 1 });

  const columns = [
    { label: 'Shop', width: '1.4fr', wide: true, render: (s) => <TwoLines main={<span className="text-lg">{s.shop_name}</span>} sub={`/${s.shop_slug}`} /> },
    { label: 'Owner', width: '1.5fr', wide: true, render: (s) => <TwoLines main={`${s.first_name || ''} ${s.last_name || ''}`.trim() || 'No name given'} sub={s.email} /> },
    { label: 'Orders', width: '0.6fr', render: (s) => s.total_orders },
    { label: 'Sales', width: '1.1fr', render: (s) => <span className="font-black text-zinc-900 text-base">{formatPrice(s.total_revenue)}</span> },
    { label: 'Rating', width: '0.6fr', render: (s) => (s.average_rating > 0 ? `${parseFloat(s.average_rating).toFixed(1)} ★` : 'None') },
    { label: 'Status', width: '1fr', render: (s) => <Pill className={STATUS_PILLS[s.verification_status] || 'border-zinc-200 bg-zinc-100 text-zinc-600'}>{s.verification_status}</Pill> },
    {
      label: 'Actions',
      width: '1.2fr',
      wide: true,
      render: (s) => (
        <div className="flex flex-wrap gap-x-6">
          {(ACTIONS[s.verification_status] || []).map((action) => (
            <button
              key={action.type}
              onClick={() => setOpen({ seller: s, action })}
              className={`py-2 text-xs font-bold uppercase tracking-widest transition-colors ${action.type === 'approve' ? 'text-cinematic-dark hover:text-zinc-900' : 'text-zinc-500 hover:text-red-600'}`}
            >
              {action.label}
            </button>
          ))}
        </div>
      ),
    },
  ];

  return (
    <CinematicDashboardLayout area="admin">
      <PageHero eyebrow="Accounts & approval" title="Sellers" />
      <div className="py-8 grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-x-8 gap-y-4">
        <SelectField label="Status" value={filters.status} onChange={(status) => filterBy({ status })} options={STATUS_OPTIONS} />
        <SearchField placeholder="Search by shop name or email" value={filters.search} onChange={(search) => filterBy({ search })} />
      </div>
      {error ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading /> : (
        <div className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <DataList columns={columns} rows={data.sellers} empty="No sellers found" />
          <Pager pagination={data.pagination} noun="sellers" onPage={(page) => setFilters({ ...filters, page })} />
        </div>
      )}
      {open && (
        <ActionModal
          {...open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            reload();
          }}
        />
      )}
    </CinematicDashboardLayout>
  );
}
