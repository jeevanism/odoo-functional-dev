import { useState } from 'react';
import { PrDiffLine } from '../types/curriculum';

interface SpotTheBugCardProps {
  title: string;
  scenario: string;
  lines: PrDiffLine[];
}

export function SpotTheBugCard({ title, scenario, lines }: SpotTheBugCardProps) {
  const [selectedLines, setSelectedLines] = useState<number[]>([]);
  const [revealAll, setRevealAll] = useState(false);

  const bugLines = lines.filter((l) => Boolean(l.bug));
  const foundCount = bugLines.filter(
    (l) => revealAll || selectedLines.includes(l.lineNumber)
  ).length;
  const falseCount = selectedLines.filter(
    (num) => !bugLines.some((b) => b.lineNumber === num)
  ).length;

  const toggleLine = (lineNumber: number) => {
    setSelectedLines((prev) =>
      prev.includes(lineNumber) ? prev.filter((n) => n !== lineNumber) : [...prev, lineNumber]
    );
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-slate-900">
            PR Review Challenge: {title}
          </h2>
          <p className="text-sm text-slate-600">{scenario}</p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200 tabular-nums">
          Bugs Spotted: {foundCount} / {bugLines.length}
        </span>
      </div>

      <p className="text-xs text-slate-500">
        Click the diff lines below that you would reject in an Odoo 20.0 CE pull request review.
      </p>

      <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900 text-slate-100">
        {lines.map((line) => {
          const isSelected = selectedLines.includes(line.lineNumber);
          const isBug = Boolean(line.bug);
          const showBug = isBug && (isSelected || revealAll);
          const showClean = !isBug && isSelected;

          return (
            <div key={line.lineNumber} className="border-b border-slate-800/80 last:border-b-0">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleLine(line.lineNumber)}
                className={`w-full text-left flex items-center gap-3 px-4 py-2 font-mono text-xs transition-colors ${
                  showBug
                    ? 'bg-rose-950/60 hover:bg-rose-950/80'
                    : showClean
                      ? 'bg-slate-800'
                      : line.kind === 'add'
                        ? 'bg-teal-950/25 hover:bg-slate-800/80'
                        : 'hover:bg-slate-800/70'
                }`}
              >
                <span className="w-5 text-slate-500 select-none tabular-nums">
                  {line.lineNumber}
                </span>
                <span className="w-3 font-bold text-teal-400">
                  {line.kind === 'add' ? '+' : ' '}
                </span>
                <code className="flex-1 whitespace-pre-wrap">{line.code}</code>
                {showBug && (
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                    BUG
                  </span>
                )}
                {showClean && (
                  <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 text-[10px] font-bold">
                    CLEAN
                  </span>
                )}
              </button>

              {showBug && line.bug && (
                <div className="px-5 py-3 bg-rose-950/40 border-t border-rose-500/30 text-xs space-y-1">
                  <div className="font-semibold text-rose-200">{line.bug.title}</div>
                  <p className="text-slate-200">
                    <strong className="text-rose-200">Impact:</strong> {line.bug.impact}
                  </p>
                  <p className="text-teal-300">
                    <strong>Odoo 20 CE Fix:</strong>{' '}
                    <code className="font-mono">{line.bug.fix}</code>
                  </p>
                </div>
              )}

              {showClean && (
                <div className="px-5 py-2 bg-slate-800/70 text-xs text-slate-300">
                  Safe line—keep checking for ORM, transaction, or security flaws.
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRevealAll(true)}
            className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
          >
            Reveal All Bugs
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedLines([]);
              setRevealAll(false);
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
          >
            Reset Review
          </button>
        </div>
        {falseCount > 0 && (
          <span className="text-xs text-slate-500">
            {falseCount} clean line{falseCount > 1 ? 's' : ''} flagged.
          </span>
        )}
      </div>
    </section>
  );
}
