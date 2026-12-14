import { Menu, Plus, User } from 'lucide-react';
import SearchBar from './SearchBar';

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

const SOCKET_BADGE_MAP = {
  connected: {
    label: 'Live Sync',
    title: 'Real-time Socket.IO sync active',
    pillClass: 'border-[#C5DACD] bg-[#EAF3ED] text-[#214A39]',
    dotClass: 'bg-[#257355]',
  },
  connecting: {
    label: 'Connecting...',
    title: 'Connecting to real-time sync server',
    pillClass: 'border-[#DFD9CC] bg-[#EFECE4] text-[#5C564D]',
    dotClass: 'bg-[#8A7F6E] animate-pulse',
  },
  reconnecting: {
    label: 'Reconnecting...',
    title: 'Attempting to reconnect real-time sync',
    pillClass: 'border-[#E7D69A] bg-[#FFF4D4] text-[#5E4B14]',
    dotClass: 'bg-[#C48B22] animate-pulse',
  },
  disconnected: {
    label: 'Sync Paused',
    title: 'Real-time Socket.IO disconnected',
    pillClass: 'border-[#ECC7BE] bg-[#FCECE8] text-[#8E3524]',
    dotClass: 'bg-[#C4572D]',
  },
  error: {
    label: 'Sync Offline',
    title: 'Real-time Socket.IO connection error',
    pillClass: 'border-[#ECC7BE] bg-[#FCECE8] text-[#8E3524]',
    dotClass: 'bg-[#C4572D]',
  },
};

/**
 * Top workspace header containing welcome greeting, search bar,
 * primary Add Note action, and a user profile placeholder.
 */
function Navbar({
  searchQuery,
  onSearchChange,
  onAddNote,
  onOpenSidebar,
  apiOnline,
  socketStatus,
}) {
  const statusBadge =
    SOCKET_BADGE_MAP[socketStatus] ||
    (apiOnline === true
      ? SOCKET_BADGE_MAP.connected
      : apiOnline === false
        ? SOCKET_BADGE_MAP.error
        : null);

  return (
    <header className="sticky top-0 z-20 border-b border-[#E2DDD2] bg-[#F6F3EC]/92 px-4 py-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
        {/* Left: mobile drawer toggle + welcome greeting */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD9CC] bg-[#FCFBF7] text-[#1E1B18] transition-colors hover:bg-[#EAE5DA] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div>
            <div className="flex items-center gap-2.5">
              <h1
                className="text-xl font-semibold tracking-tight text-[#1E1B18] sm:text-2xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {getGreeting()}, welcome back
              </h1>
              {statusBadge && (
                <span
                  title={statusBadge.title}
                  className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium sm:inline-flex ${statusBadge.pillClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dotClass}`} />
                  {statusBadge.label}
                </span>
              )}
            </div>
            <p className="text-xs text-[#676158] sm:text-sm">
              Capture ideas, organise coursework, and keep priorities pinned.
            </p>
          </div>
        </div>

        {/* Right: search bar + add note button + profile placeholder */}
        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap md:justify-end">
          <div className="min-w-0 flex-1 sm:w-64 md:w-72 lg:w-80">
            <SearchBar value={searchQuery} onChange={onSearchChange} />
          </div>

          <button
            type="button"
            onClick={onAddNote}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#1F4D42] px-4 py-2.5 text-sm font-semibold text-[#FCFBF7] shadow-xs transition-all duration-150 hover:bg-[#163A31] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Note</span>
          </button>

          {/* User profile placeholder */}
          <div
            title="User profile placeholder"
            className="hidden items-center gap-2 rounded-xl border border-[#DFD9CC] bg-[#FCFBF7] py-1.5 pr-3 pl-1.5 sm:inline-flex"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E4DFD4] text-[#433E37]">
              <User className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-medium text-[#433E37]">Guest</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
