import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CodeLanguage } from '../types/curriculum';

interface CodeBlockProps {
  code: string;
  language?: CodeLanguage;
  filename?: string;
  label?: string;
  variant?: 'default' | 'naive' | 'engineered' | 'command';
  compact?: boolean;
}

const PY_KEYWORDS = new Set([
  'class', 'def', 'return', 'if', 'elif', 'else', 'for', 'in', 'not', 'and',
  'or', 'try', 'except', 'with', 'as', 'from', 'import', 'pass', 'raise',
  'lambda', 'True', 'False', 'None', 'self', 'cls', 'super', 'any', 'sum', 'abs', 'max',
]);

function highlightLine(line: string, language: CodeLanguage): React.ReactNode {
  const trimmed = line.trim();
  if (
    (language === 'python' || language === 'bash' || language === 'csv') &&
    trimmed.startsWith('#')
  ) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  if (language === 'sql' && trimmed.startsWith('--')) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  if (language === 'xml' && trimmed.startsWith('<!--')) {
    return <span className="text-slate-400 italic">{line}</span>;
  }

  if (language === 'xml') {
    const parts = line.split(/(<\/?[a-zA-Z0-9_:-]+|\/?>|"[^"]*"|'[^']*')/g);
    return parts.map((part, idx) => {
      if (part.startsWith('<') || part === '>' || part === '/>') {
        return <span key={idx} className="text-sky-300">{part}</span>;
      }
      if ((part.startsWith('"') && part.endsWith('"')) || (part.startsWith("'") && part.endsWith("'"))) {
        return <span key={idx} className="text-emerald-300">{part}</span>;
      }
      return <span key={idx}>{part}</span>;
    });
  }

  if (language === 'python') {
    const commentIdx = line.indexOf('  #');
    const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';
    const tokens = codePart.split(/("[^"]*"|'[^']*'|@[a-zA-Z0-9_.]+|\b[a-zA-Z_][a-zA-Z0-9_]*\b)/g);

    return (
      <>
        {tokens.map((tok, idx) => {
          if (!tok) return null;
          if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
            return <span key={idx} className="text-emerald-300">{tok}</span>;
          }
          if (tok.startsWith('@')) {
            return <span key={idx} className="text-amber-300">{tok}</span>;
          }
          if (PY_KEYWORDS.has(tok)) {
            return <span key={idx} className="text-fuchsia-300 font-medium">{tok}</span>;
          }
          return <span key={idx}>{tok}</span>;
        })}
        {commentPart && <span className="text-slate-400 italic">{commentPart}</span>}
      </>
    );
  }

  return line;
}

export function CodeBlock({
  code,
  language = 'python',
  filename,
  label,
  variant = 'default',
  compact = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const lines = code.trimEnd().split('\n');

  const headerBorderClass =
    variant === 'naive'
      ? 'border-rose-500/25 bg-rose-950/35'
      : variant === 'engineered'
        ? 'border-teal-500/25 bg-teal-950/35'
        : 'border-slate-800 bg-slate-900/90';

  const labelColorClass =
    variant === 'naive'
      ? 'text-rose-300'
      : variant === 'engineered'
        ? 'text-teal-300'
        : 'text-slate-300';

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0F172A] text-slate-100 overflow-hidden">
      {(filename || label || variant === 'command') && (
        <div
          className={`flex items-center justify-between gap-4 px-4 py-2.5 border-b ${headerBorderClass}`}
        >
          <div className="flex items-center gap-2.5 min-w-0 text-xs">
            {label && (
              <span className={`font-semibold whitespace-nowrap ${labelColorClass}`}>
                {label}
              </span>
            )}
            {label && filename && (
              <span className="text-slate-500" aria-hidden="true">·</span>
            )}
            {filename && (
              <span className="font-mono text-slate-400 truncate">{filename}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
            aria-label={copied ? 'Copied code' : 'Copy code'}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      )}

      <div className={`code-scroll overflow-x-auto ${compact ? 'p-3' : 'p-4'}`}>
        <pre className="font-mono text-[13px] leading-relaxed tracking-normal">
          <code>
            {lines.map((line, i) => (
              <div key={i} className="table-row">
                {!compact && variant !== 'command' && (
                  <span className="table-cell select-none pr-4 text-right text-slate-600 tabular-nums w-8">
                    {i + 1}
                  </span>
                )}
                <span className="table-cell whitespace-pre">
                  {highlightLine(line, language)}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
