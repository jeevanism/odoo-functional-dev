import { AppView } from '../types/curriculum';
import versionPin from '../data/generated/version_pin.json';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onPrimaryAction: () => void;
  primaryLabel: string;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'curriculum', label: 'Business Domains' },
  { id: 'model-map', label: 'Model Map' },
  { id: 'migration', label: 'v20 Migration' },
  { id: 'troubleshoot', label: 'Error Hub' },
  { id: 'generators', label: 'Generators' },
];

export function TopNav({
  activeView,
  onNavigate,
  onPrimaryAction,
  primaryLabel,
}: TopNavProps) {
  const effectiveActive = activeView === 'lesson' ? 'curriculum' : activeView;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Wordmark + Odoo 20.0 CE Version Pin */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 hover:text-[#714B67] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#714B67]"
          >
            Odoo 20 Handbook
          </button>
          <span
            title={`Pinned to odoo/odoo ${versionPin.odooBranch} (${versionPin.odooCommit}) on ${versionPin.postgresImage}`}
            className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold bg-[#714B67]/8 text-[#714B67] border border-[#714B67]/25 whitespace-nowrap shrink-0"
          >
            CE {versionPin.odooVersion} &middot; {versionPin.odooShortSha}
          </span>
        </div>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = effectiveActive === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#714B67] ${
                  isActive
                    ? 'text-[#714B67]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#714B67]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#714B67]"
          >
            {primaryLabel}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-5 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = effectiveActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 ${
                isActive
                  ? 'text-[#714B67] underline underline-offset-4'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
