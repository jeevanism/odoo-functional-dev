import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import { MIGRATION_ITEMS } from '../data/migrationData';
import { CodeBlock } from './CodeBlock';

interface MigrationViewProps {
  onOpenGenerator: (tab: 'ir-access' | 'xpath' | 'manifest') => void;
}

export function MigrationView({ onOpenGenerator }: MigrationViewProps) {
  const [expandedId, setExpandedId] = useState<string>(MIGRATION_ITEMS[0].id);

  return (
    <div className="py-8 pb-20 space-y-8">
      {/* Header */}
      <div className="pb-6 border-b border-slate-200 space-y-2">
        <p className="text-xs font-medium text-slate-500">
          Pillar 2 · Authoritative Odoo 20.0 Technical Changes &amp; Migration Patterns
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance">
          Legacy (≤ v19) to Odoo 20.0 Native Matrix
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Replace deprecated Odoo 17–19 habits with authoritative v20-native patterns. Click any row
          below to inspect the side-by-side code diff, migration checklist, and verification command.
        </p>
      </div>

      {/* Summary Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">Category</th>
                <th className="py-3.5 px-5">Legacy Pattern (≤ v19)</th>
                <th className="py-3.5 px-5">Odoo 20.0 Native Architecture</th>
                <th className="py-3.5 px-5">Impact</th>
                <th className="py-3.5 px-5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {MIGRATION_ITEMS.map((item) => {
                const isOpen = expandedId === item.id;
                const impactColor =
                  item.impactLevel === 'Breaking'
                    ? 'text-rose-800 font-semibold'
                    : item.impactLevel === 'Deprecation'
                      ? 'text-amber-800 font-semibold'
                      : 'text-teal-800 font-semibold';

                return (
                  <tr
                    key={item.id}
                    onClick={() => setExpandedId(isOpen ? '' : item.id)}
                    className={`cursor-pointer transition-colors ${
                      isOpen ? 'bg-[#714B67]/[0.04]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-4 px-5 text-xs font-medium text-slate-500 whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-4 px-5 font-mono text-xs text-slate-600">
                      {item.legacyTitle}
                    </td>
                    <td className="py-4 px-5 font-semibold text-slate-900">
                      {item.v20Title}
                    </td>
                    <td className={`py-4 px-5 text-xs whitespace-nowrap ${impactColor}`}>
                      {item.impactLevel}
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedId(isOpen ? '' : item.id);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#714B67] hover:text-[#5C3B53]"
                      >
                        <span>{isOpen ? 'Hide diff' : 'Inspect diff'}</span>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Side-by-Side Diff Panel for Selected Migration Item */}
      {MIGRATION_ITEMS.map((item) => {
        if (item.id !== expandedId) return null;
        return (
          <section
            key={item.id}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="space-y-1.5 max-w-3xl">
                <div className="text-xs text-slate-500">
                  {item.category} · {item.impactLevel} · Verified on Odoo 20.0
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  {item.v20Title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>
              </div>

              {item.relatedGenerator && (
                <button
                  type="button"
                  onClick={() => onOpenGenerator(item.relatedGenerator!)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>
                    Open {item.relatedGenerator === 'ir-access' ? 'ir.access.csv Builder' : 'XPath Live Tester'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
              <CodeBlock
                code={item.legacyCode}
                language={item.legacyLanguage}
                filename={item.legacyFile}
                label="Legacy Pattern (<= v19)"
                variant="naive"
              />
              <CodeBlock
                code={item.v20Code}
                language={item.v20Language}
                filename={item.v20File}
                label="Odoo 20.0 Native"
                variant="engineered"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-7 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Migration Checklist
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5 leading-relaxed">
                  {item.migrationChecklist.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Audit / Verification Command
                </h3>
                <CodeBlock
                  code={item.verifyCommand}
                  language="bash"
                  label="Shell Check"
                  variant="command"
                  compact
                />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
