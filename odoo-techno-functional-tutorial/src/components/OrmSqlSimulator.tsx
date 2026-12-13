import { useState } from 'react';

type ScaleSize = 10 | 1000 | 50000;
type PatternMode = 'compare' | 'naive' | 'engineered';

interface ScaleMetrics {
  label: string;
  naiveQueries: number;
  naiveMemory: string;
  engineeredQueries: number;
  engineeredMemory: string;
  note: string;
}

const SCALE_METRICS: Record<ScaleSize, ScaleMetrics> = {
  10: {
    label: '10 rows (Dev Test)',
    naiveQueries: 21,
    naiveMemory: '0.4 MB',
    engineeredQueries: 1,
    engineeredMemory: '0.1 MB',
    note: 'Hides the bug locally—looks fast in unit tests.',
  },
  1000: {
    label: '1,000 rows (Small DB)',
    naiveQueries: 2001,
    naiveMemory: '18 MB',
    engineeredQueries: 1,
    engineeredMemory: '0.4 MB',
    note: 'Noticeable lag (~1.5–3s) under concurrent workers.',
  },
  50000: {
    label: '50,000 rows (Production)',
    naiveQueries: 100001,
    naiveMemory: '420+ MB',
    engineeredQueries: 1,
    engineeredMemory: '1.8 MB',
    note: 'Risks limit_time_real / limit_memory_hard worker kills.',
  },
};

export function OrmSqlSimulator() {
  const [scale, setScale] = useState<ScaleSize>(1000);
  const [mode, setMode] = useState<PatternMode>('compare');
  const metrics = SCALE_METRICS[scale];
  const reductionPct = (
    ((metrics.naiveQueries - metrics.engineeredQueries) / metrics.naiveQueries) *
    100
  ).toFixed(2);

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            ORM-to-SQL Cost Simulator (<code className="font-mono text-base">stock.move</code>)
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Compare aggregating valuation moves with a naive Python loop vs. Odoo 20{' '}
            <code className="font-mono text-xs text-slate-800">_read_group()</code>.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
          {(
            [
              { id: 'compare', label: 'Side-by-Side' },
              { id: 'naive', label: 'Naive Loop' },
              { id: 'engineered', label: '_read_group()' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {([10, 1000, 50000] as const).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => setScale(size)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors ${
                scale === size
                  ? 'bg-[#714B67]/8 border-[#714B67] text-[#714B67]'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {SCALE_METRICS[size].label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-600" role="status">
          At <strong className="tabular-nums">{scale.toLocaleString()}</strong> rows:{' '}
          <code className="font-mono">_read_group()</code> executes{' '}
          <strong className="text-teal-800">1 SQL query</strong> instead of{' '}
          <strong className="text-rose-800 tabular-nums">
            {metrics.naiveQueries.toLocaleString()}
          </strong>{' '}
          ({reductionPct}% fewer database round-trips). {metrics.note}
        </p>
      </div>

      <div className={`grid gap-4 ${mode === 'compare' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {(mode === 'compare' || mode === 'naive') && (
          <div className="border border-rose-200 bg-rose-50/40 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-rose-900">Naive Python Loop (N+1 Trap)</span>
              <span className="font-mono font-semibold text-rose-800 tabular-nums">
                {metrics.naiveQueries.toLocaleString()} SQL queries &middot; {metrics.naiveMemory}
              </span>
            </div>
            <pre className="bg-slate-900 text-slate-100 rounded-md p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{`totals = defaultdict(float)
moves = self.env["stock.move"].search([("state", "=", "done")])
for move in moves:
    prod = self.env["product.product"].browse(move.product_id.id)
    totals[prod.id] += move.value`}</code>
            </pre>
          </div>
        )}

        {(mode === 'compare' || mode === 'engineered') && (
          <div className="border border-teal-200 bg-teal-50/40 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-teal-900">Engineered (`_read_group()` SQL)</span>
              <span className="font-mono font-semibold text-teal-800 tabular-nums">
                {metrics.engineeredQueries} SQL query &middot; {metrics.engineeredMemory}
              </span>
            </div>
            <pre className="bg-slate-900 text-slate-100 rounded-md p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{`grouped = self.env["stock.move"]._read_group(
    domain=[("state", "=", "done")],
    groupby=["product_id"],
    aggregates=["value:sum", "quantity:sum"],
)
totals = {product.id: val for product, val, _qty in grouped}`}</code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
