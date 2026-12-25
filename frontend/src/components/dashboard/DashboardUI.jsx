import { motion as Motion } from 'framer-motion';
import { statusLabel, statusPill } from '../../utils/orderStatus';

const EYEBROW = 'text-zinc-500 font-bold tracking-[0.2em] uppercase text-xs';

export function PageHero({ eyebrow, title, children }) {
  return (
    <div className="pt-6 sm:pt-12 pb-12 sm:pb-20 border-b border-zinc-200">
      <p className={`${EYEBROW} mb-6`}>{eyebrow}</p>
      <Motion.h1
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="text-[clamp(2.75rem,13vw,4rem)] sm:text-[80px] xl:text-[120px] font-black tracking-tighter leading-[0.9] text-cinematic-dark break-words"
      >
        {title}
      </Motion.h1>
      {children}
    </div>
  );
}

/** Headline figures. Each stat: { label, value, note }. */
export function StatRow({ stats }) {
  return (
    <dl className="py-12 sm:py-20 border-b border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-10">
      {stats.map((stat) => (
        <div key={stat.label} className="border-t-2 border-zinc-900 pt-6 min-w-0">
          <dt className={`${EYEBROW} mb-3`}>{stat.label}</dt>
          <dd className="text-[clamp(2rem,9vw,3rem)] sm:text-4xl xl:text-5xl font-black tracking-tight text-zinc-900 break-words">{stat.value}</dd>
          <dd className="text-sm text-zinc-500 mt-3">{stat.note}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({ title, action, children }) {
  return (
    <section className="py-12 sm:py-20 border-b border-zinc-200 last:border-b-0">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8 sm:mb-10">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Loading() {
  return (
    <div className="h-[30vh] flex items-center justify-center" role="status" aria-label="Loading">
      <div className="w-10 h-10 border-4 border-cinematic-dark border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export function LoadError({ message, onRetry }) {
  return (
    <div className="py-20" role="alert">
      <p className="text-3xl font-black tracking-tight text-zinc-900">That didn't load.</p>
      <p className="mt-2 text-zinc-500">{message}</p>
      <button
        onClick={onRetry}
        className="mt-8 px-6 py-3 border-2 border-zinc-900 text-zinc-900 font-bold tracking-widest uppercase text-xs hover:bg-zinc-900 hover:text-white transition-colors"
      >
        Try again
      </button>
    </div>
  );
}

export function Pill({ className, children }) {
  return (
    <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

export const StatusPill = ({ status }) => <Pill className={statusPill(status)}>{statusLabel(status)}</Pill>;

/** A main line with a quieter one under it. */
export function TwoLines({ main, sub }) {
  return (
    <div className="min-w-0">
      <p className="font-bold text-zinc-900 break-words">{main}</p>
      <p className="text-zinc-500 text-xs font-medium mt-1 break-words">{sub}</p>
    </div>
  );
}

/**
 * Rows as a table on large screens and as cards on phones.
 * Each column: { label, width (a grid track), render(row, index), wide (own line on phones) }.
 */
export function DataList({ columns, rows, rowKey = (row) => row.id, empty }) {
  if (!rows?.length) {
    return <p className="border-t-2 border-zinc-900 py-16 text-2xl font-black tracking-tight text-zinc-400">{empty}</p>;
  }
  const tracks = { '--tracks': columns.map((column) => column.width || 'minmax(0, 1fr)').join(' ') };
  const grid = 'grid grid-cols-2 xl:[grid-template-columns:var(--tracks)] gap-x-4 xl:gap-x-6';

  return (
    <div role="table" className="border-t-2 border-zinc-900" style={tracks}>
      <div role="row" className={`${grid} max-xl:sr-only py-5`}>
        {columns.map((column) => (
          <div key={column.label} role="columnheader" className="text-zinc-500 font-bold tracking-[0.15em] uppercase text-[11px]">{column.label}</div>
        ))}
      </div>
      {rows.map((row, index) => (
        <div key={rowKey(row)} role="row" className={`${grid} gap-y-4 py-6 border-t border-zinc-200 max-xl:first-of-type:border-t-0 xl:items-center hover:bg-zinc-50/50 transition-colors`}>
          {columns.map((column) => (
            <div key={column.label} role="cell" className={`min-w-0 text-sm text-zinc-600 ${column.wide ? 'col-span-2 xl:col-span-1' : ''}`}>
              {!column.wide && (
                <p aria-hidden="true" className="xl:hidden mb-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">{column.label}</p>
              )}
              {column.render(row, index)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Pager({ pagination, noun, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  const { page, pages, limit, total } = pagination;
  const button =
    'px-5 py-3 border-2 border-zinc-900 text-zinc-900 font-bold tracking-widest uppercase text-xs transition-colors enabled:hover:bg-zinc-900 enabled:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed';
  return (
    <nav aria-label="Pages" className="pt-8 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-4">
      <p className="text-sm text-zinc-500">
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} {noun}
      </p>
      <div className="flex gap-3">
        <button onClick={() => onPage(page - 1)} disabled={page <= 1} className={button}>Previous</button>
        <button onClick={() => onPage(page + 1)} disabled={page >= pages} className={button}>Next</button>
      </div>
    </nav>
  );
}

const FIELD =
  'w-full bg-transparent border-b-2 border-zinc-300 py-3 text-base sm:text-sm font-bold text-zinc-900 focus:outline-none focus:border-cinematic-dark transition-colors placeholder:text-zinc-400 placeholder:font-medium';

/** options: [value, label] pairs. */
export function SelectField({ label, value, onChange, options }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} cursor-pointer`}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  );
}

export function SearchField({ placeholder, value, onChange }) {
  return (
    <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className={FIELD} />
  );
}
