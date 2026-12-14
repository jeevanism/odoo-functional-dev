import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { TROUBLESHOOTING_ITEMS } from '../data/troubleshootingData';
import { TroubleshootingItem } from '../types/curriculum';
import { CodeBlock } from './CodeBlock';

interface TroubleshootingViewProps {
  onOpenLesson: (lessonId: string) => void;
}

const CATEGORIES: ('All' | TroubleshootingItem['category'])[] = [
  'All',
  'ORM',
  'Security',
  'Database',
  'Views & XML',
  'Multi-Company',
  'Performance',
];

export function TroubleshootingView({ onOpenLesson }: TroubleshootingViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | TroubleshootingItem['category']>('All');
  const [activeId, setActiveId] = useState<string>(TROUBLESHOOTING_ITEMS[0].id);

  const filtered = useMemo(() => {
    return TROUBLESHOOTING_ITEMS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        item.errorType.toLowerCase().includes(q) ||
        item.signature.toLowerCase().includes(q) ||
        item.symptoms.toLowerCase().includes(q) ||
        item.rootCause.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  const activeItem =
    filtered.find((item) => item.id === activeId) ?? filtered[0] ?? null;

  return (
    <div className="py-8 pb-20 space-y-8">
      {/* Header & Fast Traceback Search */}
      <div className="pb-6 border-b border-slate-200 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Production Error Diagnostic Reference · Search Exact Odoo Tracebacks
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Why Did This Break?
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            Paste an exception class or traceback fragment—like{' '}
            <code className="font-mono text-xs text-slate-800">Expected singleton</code>,{' '}
            <code className="font-mono text-xs text-slate-800">SerializationFailure</code>, or{' '}
            <code className="font-mono text-xs text-slate-800">InFailedSqlTransaction</code>—for
            immediate root causes and Odoo 20 fixes.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search traceback (e.g. Expected singleton, AccessError, noupdate, xpath)..."
              aria-label="Search Odoo error messages"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Troubleshooting Workspace */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No error diagnostics match <span className="font-mono text-slate-900">"{query}"</span>.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
          >
            Show all {TROUBLESHOOTING_ITEMS.length} production errors
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Error Index */}
          <div className="lg:col-span-4 space-y-2">
            {filtered.map((item) => {
              const isSelected = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  className={`w-full text-left p-4 rounded-lg border transition-colors space-y-1.5 ${
                    isSelected
                      ? 'bg-[#714B67]/5 border-[#714B67]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{item.category}</span>
                    <span
                      className={
                        item.frequency === 'Production Critical'
                          ? 'text-rose-700 font-semibold'
                          : 'text-slate-500'
                      }
                    >
                      {item.frequency}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-semibold text-slate-900">
                    {item.errorType}
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 truncate">
                    {item.signature}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Diagnostic Detail */}
          {activeItem && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="space-y-2 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{activeItem.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-rose-800">{activeItem.frequency}</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  {activeItem.errorType}
                </h2>
                <div className="font-mono text-xs bg-rose-50 text-rose-950 border border-rose-200/80 px-3.5 py-2.5 rounded-md overflow-x-auto">
                  {activeItem.signature}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                <div className="space-y-1">
                  <h3 className="font-display text-xs font-semibold text-slate-500">
                    Typical Symptom
                  </h3>
                  <p className="text-slate-700 leading-relaxed">{activeItem.symptoms}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-xs font-semibold text-slate-500">
                    Root Cause
                  </h3>
                  <p className="text-slate-800 font-medium leading-relaxed">
                    {activeItem.rootCause}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                <CodeBlock
                  code={activeItem.brokenCode}
                  language={activeItem.brokenLanguage}
                  label="Broken Pattern"
                  variant="naive"
                  compact
                />
                <CodeBlock
                  code={activeItem.fixedCode}
                  language={activeItem.fixedLanguage}
                  label="Odoo 20 Fix"
                  variant="engineered"
                  compact
                />
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600">
                  Fast Verification / Debug Command
                </h3>
                <CodeBlock
                  code={activeItem.debugCommand}
                  language="bash"
                  label="CLI Diagnostic"
                  variant="command"
                  compact
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Want the full architectural deep-dive behind this error?
                </span>
                <button
                  type="button"
                  onClick={() => onOpenLesson(activeItem.relatedLessonId)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#714B67] hover:text-[#5C3B53] whitespace-nowrap"
                >
                  <span>Read Related Lesson</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
