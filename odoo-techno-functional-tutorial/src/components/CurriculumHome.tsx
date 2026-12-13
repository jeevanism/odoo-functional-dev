import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  GitBranch,
  Search,
  Terminal,
  Wrench,
} from 'lucide-react';
import { ALL_LESSONS } from '../data/lessons';
import versionPin from '../data/generated/version_pin.json';
import { AppView, Lesson, PillarId } from '../types/curriculum';

interface CurriculumHomeProps {
  completedLessons: string[];
  onOpenLesson: (lessonId: string) => void;
  onNavigate: (view: AppView) => void;
}

const HERO_STEPS = [
  {
    id: 'confirm',
    label: 'Confirm Order',
    functionalClick: 'Salesperson clicks Confirm on SO0042',
    functionalEffect:
      'Quotation locks into Sales Order; outgoing Delivery Order WH/OUT/0019 is generated automatically.',
    technicalHook: 'sale.order._action_confirm() -> sale.order.line._action_launch_stock_rule()',
    technicalDetail:
      'Calls _prepare_procurement_values() to pass custom fields cleanly into stock.move without coupling sale to stock.',
    tables: 'sale_order · stock_picking · stock_move',
  },
  {
    id: 'validate',
    label: 'Validate Delivery',
    functionalClick: 'Warehouse clicks Validate on WH/OUT/0019',
    functionalEffect:
      'On-hand stock.quant decreases; automated Anglo-Saxon valuation posts directly from stock.move.',
    technicalHook: 'stock.picking.button_validate() -> stock.move._set_value() -> _create_account_move()',
    technicalDetail:
      'Odoo 20 CE replaces stock.valuation.layer: move valuation lives on stock.move (value, remaining_qty) and product.value.',
    tables: 'stock_quant · stock_move · product_value · account_move',
  },
  {
    id: 'invoice',
    label: 'Post Invoice',
    functionalClick: 'Billing creates and posts INV/2026/00108',
    functionalEffect:
      'Receivable balance posts; payment moves status from "In Payment" (in_payment) to "Paid" (paid) upon reconciliation.',
    technicalHook: 'sale.order._prepare_invoice() -> account.move._post()',
    technicalDetail:
      'Odoo 20 CE secures models via unified ir.access (ir.access.csv) and parent_id hierarchies on account.account.',
    tables: 'account_move · account_move_line · ir_access',
  },
];

export function CurriculumHome({
  completedLessons,
  onOpenLesson,
  onNavigate,
}: CurriculumHomeProps) {
  const [pillarFilter, setPillarFilter] = useState<'all' | PillarId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroStepId, setHeroStepId] = useState<string>('confirm');

  const activeHeroStep = HERO_STEPS.find((s) => s.id === heroStepId) ?? HERO_STEPS[0];

  const orderedLessons = useMemo(() => {
    let list = [...ALL_LESSONS];

    if (pillarFilter !== 'all') {
      list = list.filter((l) => l.pillar === pillarFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.subtitle.toLowerCase().includes(q) ||
          l.apps.some((a) => a.toLowerCase().includes(q)) ||
          l.businessTrigger.scenario.toLowerCase().includes(q)
      );
    }

    return list;
  }, [pillarFilter, searchQuery]);

  const completedCount = completedLessons.length;
  const totalCount = ALL_LESSONS.length;

  const renderLessonRow = (lesson: Lesson) => {
    const isDone = completedLessons.includes(lesson.id);

    return (
      <button
        key={lesson.id}
        type="button"
        onClick={() => onOpenLesson(lesson.id)}
        className="w-full text-left group bg-white hover:bg-slate-50/90 border border-slate-200 hover:border-slate-300 rounded-lg p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#714B67]"
      >
        <div className="flex items-start gap-4 min-w-0">
          <span className="font-mono text-sm font-semibold text-slate-400 tabular-nums pt-0.5 shrink-0">
            {lesson.number}
          </span>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{lesson.pillarLabel}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono">{lesson.apps.join(', ')}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="tabular-nums">{lesson.readMinutes} min</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900 group-hover:text-[#714B67] transition-colors">
              {lesson.title}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
              {lesson.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
            {isDone ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-teal-700" />
                <span className="text-teal-800">Completed</span>
              </>
            ) : (
              <>
                <Circle className="w-4 h-4 text-slate-300" />
                <span>Open module</span>
              </>
            )}
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#714B67] group-hover:translate-x-0.5 transition-all" />
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-14 pb-20">
      {/* Hero Section: Balanced 2-Column Desktop Split */}
      <section className="pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Column: Editorial Thesis (Single Track for Odoo Developers) */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-5">
              <p className="text-xs font-medium text-slate-500">
                Odoo {versionPin.odooVersion} Community Edition Only ({versionPin.odooShortSha}) &middot;{' '}
                {totalCount} Interactive Modules &middot; Single Track for Odoo Developers
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] text-balance">
                Master Odoo 20 from business flow to database.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Built for Odoo developers who want deep functional insight into core CE ERP workflows
                through a software engineering lens—MRO,{' '}
                <code className="font-mono text-sm text-slate-800">_read_group()</code> SQL
                aggregation, savepoints, and unified{' '}
                <code className="font-mono text-sm text-slate-800">ir.access</code>.
              </p>
            </div>

            {/* Single-Track Engineering Pillars Callout */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#714B67]">
                  100% CE Source-Verified Architecture
                </span>
                <span className="font-mono text-[11px] text-teal-800 font-medium">
                  No Enterprise / Legacy Bloat
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Every workflow, hook signature, and unit test maps directly to{' '}
                <code className="font-mono text-slate-800">odoo/odoo</code> branch{' '}
                <code className="font-mono text-slate-800">20.0</code>—so the modules you build
                are performance-optimized and upgrade-safe.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenLesson(ALL_LESSONS[0].id)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors"
                >
                  Start Domain 01 &rarr;
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('generators')}
                  className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors"
                >
                  Open ir.access &amp; XPath Tools
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Live Interactive Dual-Lens Stage (Hero Focal Anchor) */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Live Dual-Lens Preview &middot; Order-to-Cash
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any ERP milestone to inspect what users click vs. what executes in Python &amp; PostgreSQL.
                  </p>
                </div>
              </div>

              <div
                className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-md"
                role="tablist"
                aria-label="Order to Cash lifecycle steps"
              >
                {HERO_STEPS.map((step, idx) => {
                  const isSelected = step.id === heroStepId;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setHeroStepId(step.id)}
                      className={`px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap truncate ${
                        isSelected
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {idx + 1}. {step.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-4 rounded-md bg-amber-50/50 border border-amber-200/70 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    Functional Lens &middot; UI &amp; Business State
                  </div>
                  <p className="text-sm font-medium text-slate-900">
                    {activeHeroStep.functionalClick}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {activeHeroStep.functionalEffect}
                  </p>
                </div>

                <div className="p-4 rounded-md bg-slate-900 text-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-teal-300">
                    Technical Lens &middot; Python &amp; SQL Hook
                  </div>
                  <p className="font-mono text-xs text-sky-300 break-words">
                    {activeHeroStep.technicalHook}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {activeHeroStep.technicalDetail}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs">
              <span className="font-mono text-slate-500">
                Tables: {activeHeroStep.tables}
              </span>
              <button
                type="button"
                onClick={() => onOpenLesson('o2c-backbone')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#714B67] hover:text-[#5C3B53]"
              >
                <span>Open Module 01</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Action Row: Direct Access to Interactive Reference Hubs */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('model-map')}
          className="text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-lg p-5 transition-colors space-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#714B67]"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#714B67]">
            <GitBranch className="w-4 h-4" />
            <span>Interactive Model Map</span>
          </div>
          <p className="text-sm font-medium text-slate-900">
            Click model links to jump to CE bridge hooks
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Explore <code className="font-mono">sale.order</code> &harr;{' '}
            <code className="font-mono">stock.picking</code> &harr;{' '}
            <code className="font-mono">account.move</code> &harr;{' '}
            <code className="font-mono">pos_stock</code>.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('troubleshoot')}
          className="text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-lg p-5 transition-colors space-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#714B67]"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-700">
            <Terminal className="w-4 h-4" />
            <span>Why Did This Break?</span>
          </div>
          <p className="text-sm font-medium text-slate-900">
            Error-first traceback lookup hub
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Instant root causes for <code className="font-mono">Expected singleton</code>,{' '}
            <code className="font-mono">AccessError</code>,{' '}
            <code className="font-mono">SerializationFailure</code>, and v20 shifts.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('generators')}
          className="text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-lg p-5 transition-colors space-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#714B67]"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
            <Wrench className="w-4 h-4" />
            <span>Odoo 20 Generators</span>
          </div>
          <p className="text-sm font-medium text-slate-900">
            Zero-login client-side builders
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Build unified <code className="font-mono">ir.access.csv</code> rules, test{' '}
            <code className="font-mono">&lt;xpath&gt;</code> selectors, and scaffold manifests.
          </p>
        </button>
      </section>

      {/* Curriculum Catalogue with Search & Pillar Filtering */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Engineering Curriculum
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Odoo 20.0 CE modules connecting real business scenarios to ORM performance, locking, and security &middot;{' '}
              <span className="tabular-nums font-medium text-slate-800">
                {completedCount}/{totalCount} completed
              </span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by model, app, or topic..."
                aria-label="Filter curriculum modules"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#714B67]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All Modules' },
                  { id: 'pillar-1', label: 'Business Flows' },
                  { id: 'pillar-3', label: 'CS & ORM' },
                  { id: 'production', label: 'Production' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPillarFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    pillarFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {orderedLessons.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No modules match <span className="font-mono text-slate-900">&ldquo;{searchQuery}&rdquo;</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setPillarFilter('all');
              }}
              className="text-xs font-semibold text-[#714B67] hover:underline"
            >
              Clear search and filters
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orderedLessons.map((lesson) => renderLessonRow(lesson))}
          </div>
        )}
      </section>
    </div>
  );
}
