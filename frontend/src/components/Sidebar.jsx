import { useEffect } from 'react';
import {
  BookOpen,
  Briefcase,
  Hash,
  Layers,
  Pin,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { PRESET_COLLECTIONS } from '../constants/notePalette';

const COLLECTION_ICONS = {
  Personal: User,
  College: BookOpen,
  Work: Briefcase,
};

/**
 * Navigation rail displaying NoteNest brand identity, primary views,
 * preset collections (Personal, College, Work), and dynamic tag filters.
 */
function Sidebar({
  activeFilter,
  onSelectFilter,
  totalCount,
  pinnedCount,
  collectionCounts,
  tagsWithCounts,
  isOpen,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  const handleSelect = (filter) => {
    onSelectFilter(filter);
    onClose();
  };

  const navItemClass = (isActive) =>
    `group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-[#1F4D42] text-[#FCFBF7] shadow-xs'
        : 'text-[#3D3831] hover:bg-[#E4DFD4]/80 hover:text-[#1E1B18]'
    }`;

  const badgeClass = (isActive) =>
    `rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
      isActive ? 'bg-[#FCFBF7]/20 text-[#FCFBF7]' : 'bg-[#E3DDD1] text-[#5D574E]'
    }`;

  return (
    <>
      {/* Mobile and tablet drawer backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#1E1B18]/35 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-68 shrink-0 flex-col border-r border-[#E2DDD2] bg-[#EFECE4] transition-[transform,visibility] duration-200 ease-out lg:visible lg:static lg:translate-x-0 ${
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        {/* Brand header */}
        <div className="flex items-center justify-between border-b border-[#E2DDD2]/80 px-5 py-5">
          <button
            type="button"
            onClick={() => handleSelect({ type: 'all' })}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F4D42] text-[#FCFBF7] shadow-xs">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16.5a1.5 1.5 0 0 1-1.5 1.5H7.5A2.5 2.5 0 0 1 5 18.5v-13Z" />
                <path d="M9 8h6" />
                <path d="M9 12h4" />
                <path d="M5 17.5A2.5 2.5 0 0 1 7.5 15H19" />
              </svg>
            </span>
            <div>
              <span
                className="block text-xl font-semibold tracking-tight text-[#1E1B18]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                NoteNest
              </span>
              <span className="block text-[11px] font-medium tracking-wide text-[#676158] uppercase">
                Quiet Workspace
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#676158] hover:bg-[#E2DDD2] hover:text-[#1E1B18] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable navigation sections */}
        <div className="flex-1 space-y-7 overflow-y-auto px-4 py-5">
          {/* Primary views */}
          <nav className="space-y-1" aria-label="Primary views">
            <button
              type="button"
              onClick={() => handleSelect({ type: 'all' })}
              className={navItemClass(activeFilter.type === 'all')}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="h-4 w-4 shrink-0" />
                <span>All Notes</span>
              </span>
              <span className={badgeClass(activeFilter.type === 'all')}>{totalCount}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect({ type: 'pinned' })}
              className={navItemClass(activeFilter.type === 'pinned')}
            >
              <span className="flex items-center gap-2.5">
                <Pin className="h-4 w-4 shrink-0" />
                <span>Pinned Notes</span>
              </span>
              <span className={badgeClass(activeFilter.type === 'pinned')}>{pinnedCount}</span>
            </button>
          </nav>

          {/* Preset collections */}
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-[#726C62] uppercase">
              Collections
            </p>
            <nav className="space-y-1" aria-label="Collections">
              {PRESET_COLLECTIONS.map((collection) => {
                const Icon = COLLECTION_ICONS[collection] || Sparkles;
                const isActive =
                  activeFilter.type === 'tag' &&
                  activeFilter.value.toLowerCase() === collection.toLowerCase();
                const count = collectionCounts[collection.toLowerCase()] || 0;

                return (
                  <button
                    key={collection}
                    type="button"
                    onClick={() =>
                      handleSelect(
                        isActive ? { type: 'all' } : { type: 'tag', value: collection }
                      )
                    }
                    className={navItemClass(isActive)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{collection}</span>
                    </span>
                    <span className={badgeClass(isActive)}>{count}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Dynamic tags list */}
          <div>
            <div className="mb-2 flex items-center justify-between px-3">
              <p className="text-[11px] font-semibold tracking-wider text-[#726C62] uppercase">
                Tags
              </p>
              {activeFilter.type === 'tag' && (
                <button
                  type="button"
                  onClick={() => handleSelect({ type: 'all' })}
                  className="text-xs font-medium text-[#1F4D42] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {tagsWithCounts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D6D0C4] px-3 py-3 text-xs leading-relaxed text-[#726C62]">
                Tags you add to notes will appear here for quick filtering.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 px-1">
                {tagsWithCounts.map(({ name, count }) => {
                  const isActive =
                    activeFilter.type === 'tag' &&
                    activeFilter.value.toLowerCase() === name.toLowerCase();

                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() =>
                        handleSelect(isActive ? { type: 'all' } : { type: 'tag', value: name })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        isActive
                          ? 'border-[#1F4D42] bg-[#1F4D42] text-[#FCFBF7]'
                          : 'border-[#DDD7CA] bg-[#F7F4ED] text-[#433E37] hover:border-[#C9C2B3] hover:bg-[#EAE5DA]'
                      }`}
                    >
                      <Hash className="h-3 w-3 opacity-75" />
                      <span>{name}</span>
                      <span
                        className={`ml-0.5 text-[10px] ${
                          isActive ? 'text-[#FCFBF7]/80' : 'text-[#767066]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer note */}
        <div className="border-t border-[#E2DDD2]/80 px-5 py-3.5 text-xs text-[#726C62]">
          Express &amp; MongoDB REST workspace
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
