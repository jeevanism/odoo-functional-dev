import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MODEL_MAP_EDGES, MODEL_MAP_NODES } from '../data/modelMapData';
import { CodeBlock } from './CodeBlock';

interface ModelMapViewProps {
  onOpenLesson: (lessonId: string) => void;
}

type FlowFilter = 'all' | 'o2c' | 'p2p' | 'accounting' | 'pos';

const FLOW_LABELS: Record<FlowFilter, string> = {
  all: 'All CE Flows',
  o2c: 'Order-to-Cash',
  p2p: 'Procure-to-Pay & MRP',
  accounting: 'Accounting v20',
  pos: 'POS Decoupling (pos_stock)',
};

const NODE_W = 196;
const NODE_H = 74;

function getEdgePath(
  from: { x: number; y: number },
  to: { x: number; y: number }
): { d: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;

  // Offset curves cleanly for long cross-canvas arcs
  const isLongHorizontal = Math.abs(dx) > 500 && Math.abs(dy) < 120;
  const bend = isLongHorizontal ? -86 : Math.abs(dx) > 250 && Math.abs(dy) > 150 ? -36 : 0;

  const cx = (from.x + to.x) / 2;
  const cy = (from.y + to.y) / 2 + bend;

  const d = `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`;
  // Point on quadratic bezier at t=0.5
  const midX = 0.25 * from.x + 0.5 * cx + 0.25 * to.x;
  const midY = 0.25 * from.y + 0.5 * cy + 0.25 * to.y;

  return { d, midX, midY };
}

export function ModelMapView({ onOpenLesson }: ModelMapViewProps) {
  const [flowFilter, setFlowFilter] = useState<FlowFilter>('all');
  const [selection, setSelection] = useState<
    { type: 'edge'; id: string } | { type: 'node'; id: string }
  >({ type: 'edge', id: 'edge-so-invoice' });

  const nodeMap = new Map(MODEL_MAP_NODES.map((n) => [n.id, n]));

  const selectedEdge =
    selection.type === 'edge'
      ? MODEL_MAP_EDGES.find((e) => e.id === selection.id)
      : undefined;
  const selectedNode =
    selection.type === 'node'
      ? MODEL_MAP_NODES.find((n) => n.id === selection.id)
      : undefined;

  return (
    <div className="py-8 pb-20 space-y-8">
      {/* Header + Flow Filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Interactive Architecture Explorer · Odoo 20.0 Core Models &amp; Bridge Modules
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Model Relationship Map
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Click any model box to inspect its PostgreSQL table and v20 schema notes, or click any
            connecting line to jump straight to the exact bridge method (such as{' '}
            <code className="font-mono text-xs text-slate-800">_prepare_invoice()</code> or{' '}
            <code className="font-mono text-xs text-slate-800">pos_stock</code>).
          </p>
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto self-start lg:self-auto"
          role="tablist"
          aria-label="Filter model flows"
        >
          {(Object.keys(FLOW_LABELS) as FlowFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={flowFilter === key}
              onClick={() => setFlowFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                flowFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {FLOW_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Zone Interactive Sandbox Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Stage (Interactive SVG Canvas) */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Click a model node or connecting bridge hook to inspect</span>
            <span className="font-mono">8 CE Models &middot; 9 Bridge Hooks</span>
          </div>

          <div className="overflow-x-auto bg-[#FAFBFC]">
            <svg
              viewBox="0 0 980 620"
              className="w-full min-w-[760px] h-auto block select-none"
              role="img"
              aria-label="Interactive Odoo 20 model relationship diagram"
            >
              <defs>
                <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="#CBD5E1" opacity="0.65" />
                </pattern>
                <marker
                  id="arrow-default"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                </marker>
                <marker
                  id="arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
                </marker>
              </defs>

              <rect width="980" height="620" fill="url(#dot-grid)" />

              {/* Edges */}
              {MODEL_MAP_EDGES.map((edge) => {
                const fromNode = nodeMap.get(edge.from);
                const toNode = nodeMap.get(edge.to);
                if (!fromNode || !toNode) return null;

                const isMatch = flowFilter === 'all' || edge.flow === flowFilter;
                const isSelected = selection.type === 'edge' && selection.id === edge.id;
                const { d, midX, midY } = getEdgePath(fromNode, toNode);

                return (
                  <g
                    key={edge.id}
                    className="cursor-pointer"
                    opacity={isMatch ? 1 : 0.18}
                    onClick={() => setSelection({ type: 'edge', id: edge.id })}
                  >
                    {/* Wide transparent hit target */}
                    <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
                    <path
                      d={d}
                      fill="none"
                      stroke={isSelected ? '#0F766E' : '#94A3B8'}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      strokeDasharray={edge.bridgeModule === 'pos_stock' ? '5 4' : undefined}
                      markerEnd={isSelected ? 'url(#arrow-active)' : 'url(#arrow-default)'}
                    />
                    {/* Interactive Method Label */}
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-76}
                        y={-12}
                        width={152}
                        height={24}
                        rx={4}
                        fill={isSelected ? '#0F766E' : '#FFFFFF'}
                        stroke={isSelected ? '#0F766E' : '#CBD5E1'}
                        strokeWidth={1}
                      />
                      <text
                        textAnchor="middle"
                        dy="4"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={isSelected ? 600 : 500}
                        fill={isSelected ? '#FFFFFF' : '#334155'}
                      >
                        {edge.label.length > 22 ? `${edge.label.slice(0, 20)}…` : edge.label}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Nodes */}
              {MODEL_MAP_NODES.map((node) => {
                const isMatch = flowFilter === 'all' || node.flow === flowFilter;
                const isSelected = selection.type === 'node' && selection.id === node.id;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x - NODE_W / 2}, ${node.y - NODE_H / 2})`}
                    className="cursor-pointer"
                    opacity={isMatch ? 1 : 0.22}
                    onClick={() => setSelection({ type: 'node', id: node.id })}
                  >
                    <rect
                      width={NODE_W}
                      height={NODE_H}
                      rx={8}
                      fill={isSelected ? '#714B67' : '#FFFFFF'}
                      stroke={isSelected ? '#714B67' : '#CBD5E1'}
                      strokeWidth={isSelected ? 2 : 1.25}
                    />
                    <text
                      x={14}
                      y={24}
                      fontSize="11.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                      fill={isSelected ? '#F5D0FE' : '#714B67'}
                    >
                      {node.model}
                    </text>
                    <text
                      x={14}
                      y={44}
                      fontSize="13"
                      fontFamily="Bricolage Grotesque, sans-serif"
                      fontWeight={600}
                      fill={isSelected ? '#FFFFFF' : '#0F172A'}
                    >
                      {node.label}
                    </text>
                    <text
                      x={14}
                      y={61}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isSelected ? '#E2E8F0' : '#64748B'}
                    >
                      app: {node.module}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right Inspector Deck */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {selectedEdge ? (
            <>
              <div className="space-y-1.5 pb-4 border-b border-slate-100">
                <div className="text-xs font-semibold text-teal-800">
                  Bridge Connection · Module {selectedEdge.bridgeModule}
                </div>
                <h2 className="font-mono text-base font-semibold text-slate-900 break-words">
                  {selectedEdge.method}
                </h2>
                <p className="text-xs text-slate-500 font-mono">
                  {nodeMap.get(selectedEdge.from)?.model} → {nodeMap.get(selectedEdge.to)?.model}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedEdge.summary}
              </p>

              <CodeBlock
                code={selectedEdge.codeSnippet}
                language="python"
                filename={`${selectedEdge.bridgeModule}/models/hook.py`}
                compact
              />

              <button
                type="button"
                onClick={() => onOpenLesson(selectedEdge.lessonId)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors"
              >
                <span>Open Full Lesson &amp; Test Suite</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : selectedNode ? (
            <>
              <div className="space-y-1.5 pb-4 border-b border-slate-100">
                <div className="text-xs font-semibold text-[#714B67]">
                  Model Inspector · App {selectedNode.module}
                </div>
                <h2 className="font-mono text-lg font-semibold text-slate-900">
                  {selectedNode.model}
                </h2>
                <p className="text-xs font-mono text-slate-500">
                  PostgreSQL table: {selectedNode.table}
                </p>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedNode.description}
              </p>

              <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-semibold text-slate-800">
                  Odoo 20 Architectural Note
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedNode.v20Notes}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">Key Fields</div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
                  {selectedNode.keyFields.map((f) => (
                    <div
                      key={f.name}
                      className="px-3 py-2 text-xs flex items-start justify-between gap-3 bg-white"
                    >
                      <span className="font-mono font-medium text-slate-900">{f.name}</span>
                      <span className="text-right text-slate-500">
                        <span className="font-mono text-slate-700">{f.type}</span> · {f.note}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenLesson(selectedNode.lessonId)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors"
              >
                <span>Study This Model in Context</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
