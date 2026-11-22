import {
  BellRing,
  Database,
  LayoutDashboard,
  PlusCircle,
  Satellite,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/citymind';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  openAlertsCount: number;
  readingsCount: number;
  storageMode: 'local' | 'supabase';
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'satellite-map', label: 'Satellite Map', icon: Satellite },
  { id: 'add-reading', label: 'Add Reading', icon: PlusCircle },
  { id: 'all-readings', label: 'All Readings', icon: Database },
  { id: 'alerts', label: 'Alerts', icon: BellRing },
  { id: 'predictions', label: 'Predictions', icon: TrendingUp },
  { id: 'csv-upload', label: 'Upload Data', icon: Upload },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  openAlertsCount,
  readingsCount,
  storageMode,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-6 h-16 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            onSelectSection('dashboard');
            onCloseMobile();
          }}
          className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
        >
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            CityMind
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const trailingCount =
            item.id === 'alerts' && openAlertsCount > 0
              ? openAlertsCount
              : item.id === 'all-readings' && readingsCount > 0
              ? readingsCount
              : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81] ${
                isActive
                  ? 'bg-[#0F4C81] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {trailingCount !== null && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive
                      ? 'text-blue-100'
                      : item.id === 'alerts'
                      ? 'text-red-700 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {trailingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
        <p className="font-medium text-slate-700">Smart City Intelligence</p>
        <p className="leading-relaxed">
          Academic prototype ·{' '}
          {storageMode === 'supabase' ? 'Supabase DB' : 'Local store'}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10 shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
