import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { ALL_LESSONS } from '../data/lessons';
import { AppView, LensMode, Lesson } from '../types/curriculum';
import { CodeBlock } from './CodeBlock';
import { OrmSqlSimulator } from './OrmSqlSimulator';
import { SpotTheBugCard } from './SpotTheBugCard';

interface LessonViewProps {
  lesson: Lesson;
  defaultLens: LensMode;
  isCompleted: boolean;
  onToggleComplete: (lessonId: string) => void;
  onSelectLesson: (lessonId: string) => void;
  onBackToCurriculum: () => void;
  onNavigate: (view: AppView) => void;
}

export function LessonView({
  lesson,
  defaultLens,
  isCompleted,
  onToggleComplete,
  onSelectLesson,
  onBackToCurriculum,
  onNavigate,
}: LessonViewProps) {
  const [lens, setLens] = useState<LensMode>(defaultLens);
  const [selectedFlowItem, setSelectedFlowItem] = useState<{
    type: 'node' | 'edge';
    index: number;
  }>({ type: 'edge', index: 0 });
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setSelectedFlowItem({ type: 'edge', index: 0 });
    setSelectedOptionId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [lesson.id]);

  const currentIdx = ALL_LESSONS.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIdx > 0 ? ALL_LESSONS[currentIdx - 1] : null;
  const nextLesson =
    currentIdx >= 0 && currentIdx < ALL_LESSONS.length - 1
      ? ALL_LESSONS[currentIdx + 1]
      : null;

  const selectedOption = lesson.sandbox.options.find((o) => o.id === selectedOptionId);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(lesson.sandbox.odooBinCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  return (
    <div className="py-8 pb-20 space-y-10">
      {/* Lesson Top Breadcrumb & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onBackToCurriculum}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#714B67] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Curriculum</span>
          </button>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-700">Module {lesson.number}</span>
            <span aria-hidden="true">·</span>
            <span>{lesson.pillarLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{lesson.apps.join(', ')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-800 font-medium">Verified on Odoo 20.0</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance">
            {lesson.title}
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            {lesson.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 self-start md:self-end">
          <button
            type="button"
            onClick={() => onToggleComplete(lesson.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
              isCompleted
                ? 'bg-teal-50 border-teal-300 text-teal-900 hover:bg-teal-100'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 className="w-4 h-4 text-teal-700" />
            ) : (
              <Circle className="w-4 h-4 text-slate-400" />
            )}
            <span>{isCompleted ? 'Completed' : 'Mark Completed'}</span>
          </button>
        </div>
      </div>

      {/* Block 1: Business Trigger */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            01. Business Trigger
          </h2>
          <span className="text-xs text-slate-500">
            Stakeholder: {lesson.businessTrigger.stakeholder}
          </span>
        </div>
        <p className="text-base text-slate-800 leading-relaxed font-medium">
          “{lesson.businessTrigger.scenario}”
        </p>
        <p className="text-sm text-slate-600 pt-2 border-t border-slate-100">
          <span className="font-semibold text-slate-800">Engineering Constraint: </span>
          {lesson.businessTrigger.constraint}
        </p>
        {lesson.ocaReferences && lesson.ocaReferences.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">
              OCA 20.0 Source References:
            </span>
            {lesson.ocaReferences.map((ref) => (
              <a
                key={ref.url}
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-[#714B67] bg-[#714B67]/5 hover:bg-[#714B67]/10 border border-[#714B67]/20 rounded transition-colors"
              >
                <span>{ref.label}</span>
                <span className="text-[10px] text-slate-500">({ref.license})</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Dual-Lens Walkthrough: Functional vs Technical Toggle */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Functional vs. Technical Dual-Lens Walkthrough
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Switch between what users click in the ERP UI and the exact Python methods and SQL tables executing underneath.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md self-start sm:self-auto"
            role="tablist"
            aria-label="Dual lens mode"
          >
            {(
              [
                { id: 'functional', label: 'Functional Lens' },
                { id: 'split', label: 'Side-by-Side' },
                { id: 'technical', label: 'Technical Lens' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={lens === mode.id}
                onClick={() => setLens(mode.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  lens === mode.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {lesson.dualLensSteps.map((step) => (
            <div
              key={step.stepNumber}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-[#714B67] tabular-nums">
                  Step 0{step.stepNumber}
                </span>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {step.title}
                </h3>
              </div>

              <div
                className={`grid gap-4 ${
                  lens === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {(lens === 'functional' || lens === 'split') && (
                  <div className="p-4 rounded-md bg-amber-50/50 border border-amber-200/70 space-y-2">
                    <div className="text-xs font-semibold text-amber-900">
                      Functional Lens · User Action &amp; Business State
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      {step.functionalAction}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {step.functionalState}
                    </p>
                  </div>
                )}

                {(lens === 'technical' || lens === 'split') && (
                  <div className="p-4 rounded-md bg-[#0F172A] text-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-teal-300">
                      Technical Lens · Python Method &amp; Database Tables
                    </div>
                    <p className="font-mono text-xs text-sky-300 break-words">
                      {step.technicalMethod}
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {step.technicalSqlOrHook}
                    </p>
                    {step.technicalTables.length > 0 && (
                      <div className="pt-1 font-mono text-[11px] text-slate-400">
                        Tables: {step.technicalTables.join(' · ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Block 2: Functional-Technical Flow Map */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              02. Functional &amp; Model Flow Map
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Select any model node or connecting hook below to inspect fields, PostgreSQL tables, and bridge methods.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('model-map')}
            className="text-xs font-semibold text-[#714B67] hover:underline whitespace-nowrap"
          >
            Open full ERP Model Map →
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          {/* Interactive Horizontal Pipeline */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
            {lesson.flowMap.nodes.map((node, idx) => {
              const isSelectedNode =
                selectedFlowItem.type === 'node' && selectedFlowItem.index === idx;
              const edge = lesson.flowMap.edges[idx];
              const isSelectedEdge =
                selectedFlowItem.type === 'edge' && selectedFlowItem.index === idx;

              return (
                <div
                  key={node.id}
                  className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 flex-1 min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFlowItem({ type: 'node', index: idx })}
                    className={`flex-1 text-left p-4 rounded-md border transition-colors min-w-0 ${
                      isSelectedNode
                        ? 'bg-[#714B67]/5 border-[#714B67]'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold text-[#714B67] truncate">
                      {node.model}
                    </div>
                    <div className="font-display text-sm font-semibold text-slate-900 mt-1">
                      {node.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-1 truncate">
                      table: {node.table}
                    </div>
                  </button>

                  {edge && (
                    <button
                      type="button"
                      onClick={() => setSelectedFlowItem({ type: 'edge', index: idx })}
                      className={`px-3 py-2 rounded-md border text-xs font-medium transition-colors shrink-0 flex items-center justify-center gap-1.5 ${
                        isSelectedEdge
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span className="truncate max-w-[160px]">{edge.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Inspector Details */}
          <div className="pt-5 border-t border-slate-100">
            {selectedFlowItem.type === 'node' && lesson.flowMap.nodes[selectedFlowItem.index] ? (
              (() => {
                const n = lesson.flowMap.nodes[selectedFlowItem.index];
                return (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div className="md:col-span-2 space-y-1">
                      <div className="text-xs font-semibold text-slate-500">
                        Selected Model · <span className="font-mono text-slate-800">{n.model}</span>
                      </div>
                      <p className="text-slate-800 font-medium">{n.role}</p>
                      <p className="text-xs font-mono text-slate-500">
                        PostgreSQL table: {n.table}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-slate-500">Key Fields</div>
                      <p className="font-mono text-xs text-slate-800 leading-relaxed">
                        {n.keyFields.join(' · ')}
                      </p>
                    </div>
                  </div>
                );
              })()
            ) : (
              (() => {
                const e =
                  lesson.flowMap.edges[selectedFlowItem.index] ?? lesson.flowMap.edges[0];
                if (!e) return null;
                return (
                  <div className="space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-teal-800">Bridge Hook</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono text-slate-700">Module: {e.bridgeModule}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono text-[#714B67] font-semibold">{e.hookMethod}</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{e.explanation}</p>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      </section>

      {/* Block 3: Naive vs Engineered Implementation */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            03. Naive vs. Engineered Implementation
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Compare a fragile production pitfall side-by-side against the clean, upgrade-safe Odoo 20.0 implementation.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Naive Column */}
          <div className="space-y-3">
            <CodeBlock
              code={lesson.codeComparison.naiveCode}
              language={lesson.codeComparison.naiveLanguage}
              filename={lesson.codeComparison.naiveFile}
              label={`Anti-Pattern · ${lesson.codeComparison.naiveTitle}`}
              variant="naive"
            />
            <div className="bg-rose-50/60 border border-rose-200/80 rounded-lg p-4 space-y-2">
              <div className="text-xs font-semibold text-rose-900">
                Why this breaks in production
              </div>
              <ul className="space-y-1.5 text-xs text-rose-950/90 leading-relaxed list-disc pl-4">
                {lesson.codeComparison.naivePitfalls.map((pitfall, idx) => (
                  <li key={idx}>{pitfall}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Engineered Column */}
          <div className="space-y-3">
            <CodeBlock
              code={lesson.codeComparison.engineeredCode}
              language={lesson.codeComparison.engineeredLanguage}
              filename={lesson.codeComparison.engineeredFile}
              label={`Odoo 20 Native · ${lesson.codeComparison.engineeredTitle}`}
              variant="engineered"
            />
            <div className="bg-teal-50/60 border border-teal-200/80 rounded-lg p-4 space-y-2">
              <div className="text-xs font-semibold text-teal-900">
                Why this scales cleanly
              </div>
              <ul className="space-y-1.5 text-xs text-teal-950/90 leading-relaxed list-disc pl-4">
                {lesson.codeComparison.engineeredWins.map((win, idx) => (
                  <li key={idx}>{win}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Block 4: Interactive Verification & One-Click Copy & Run */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            04. Interactive Verification &amp; Test Runner
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Verify your architectural intuition, then copy the verified Odoo 20.0 test suite and CLI command.
          </p>
        </div>

        {/* Interactive Concept Check */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-sm font-semibold text-slate-900 leading-relaxed">
            {lesson.sandbox.prompt}
          </p>

          <div className="space-y-2.5">
            {lesson.sandbox.options.map((opt) => {
              const isPicked = selectedOptionId === opt.id;
              let borderStyle = 'border-slate-200 hover:border-slate-300 bg-white';
              if (isPicked && opt.isCorrect) {
                borderStyle = 'border-teal-600 bg-teal-50/50';
              } else if (isPicked && !opt.isCorrect) {
                borderStyle = 'border-rose-500 bg-rose-50/50';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOptionId(opt.id)}
                  className={`w-full text-left p-4 rounded-md border transition-colors space-y-2 ${borderStyle}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900">{opt.label}</span>
                    {isPicked && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold shrink-0">
                        {opt.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-teal-700" />
                            <span className="text-teal-800">Correct</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-rose-700" />
                            <span className="text-rose-800">Not quite</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <pre className="font-mono text-xs text-slate-600 bg-slate-100/80 px-3 py-2 rounded overflow-x-auto">
                    {opt.codePreview}
                  </pre>
                </button>
              );
            })}
          </div>

          {selectedOption && (
            <div
              className={`p-4 rounded-md text-sm leading-relaxed ${
                selectedOption.isCorrect
                  ? 'bg-teal-50 text-teal-950 border border-teal-200'
                  : 'bg-rose-50 text-rose-950 border border-rose-200'
              }`}
            >
              {selectedOption.feedback}
            </div>
          )}
        </div>

        {/* Verified Test Snippet + One-Click Copy & Run */}
        <CodeBlock
          code={lesson.sandbox.verificationCode}
          language={lesson.sandbox.verificationLanguage}
          filename={lesson.sandbox.verificationFile}
          label={lesson.sandbox.verificationTitle}
        />

        {/* One-Click Copy & Run Command Bar */}
        <div className="bg-[#0F172A] text-slate-100 rounded-lg border border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-teal-300">Verified on Odoo 20.0</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-400">One-Click Copy &amp; Run</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <a
                href={`https://github.com/${lesson.sandbox.companionPath}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-slate-300 hover:text-white inline-flex items-center gap-1 transition-colors"
              >
                <span>github.com/{lesson.sandbox.companionPath}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="font-mono text-xs text-slate-100 overflow-x-auto whitespace-nowrap py-1">
              $ {lesson.sandbox.odooBinCommand}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCommand}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {copiedCmd ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCmd ? 'Command Copied' : 'Copy Test Command'}</span>
          </button>
        </div>
      </section>

      {lesson.showOrmSimulator && <OrmSqlSimulator />}

      {lesson.prChallenge && (
        <SpotTheBugCard
          title={lesson.prChallenge.title}
          scenario={lesson.prChallenge.scenario}
          lines={lesson.prChallenge.lines}
        />
      )}

      {/* Key Takeaways */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Key Takeaways
        </h2>
        <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5 leading-relaxed">
          {lesson.keyTakeaways.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>

      {/* Lesson Sequential Navigation */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-6 border-t border-slate-200">
        {prevLesson ? (
          <button
            type="button"
            onClick={() => onSelectLesson(prevLesson.id)}
            className="text-left p-4 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors flex items-center gap-3"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-xs text-slate-500">Previous Module</div>
              <div className="font-display text-sm font-semibold text-slate-900">
                {prevLesson.number}. {prevLesson.title}
              </div>
            </div>
          </button>
        ) : (
          <div />
        )}

        {nextLesson && (
          <button
            type="button"
            onClick={() => onSelectLesson(nextLesson.id)}
            className="text-right p-4 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors flex items-center justify-end gap-3"
          >
            <div>
              <div className="text-xs text-slate-500">Next Module</div>
              <div className="font-display text-sm font-semibold text-slate-900">
                {nextLesson.number}. {nextLesson.title}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
