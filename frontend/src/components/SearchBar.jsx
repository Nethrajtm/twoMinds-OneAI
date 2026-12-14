import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

/**
 * Search input filtering notes across titles, body content, and tags.
 * Supports pressing '/' to quickly focus from anywhere in the workspace.
 */
function SearchBar({ value, onChange }) {
  const inputRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const tagName = document.activeElement?.tagName?.toLowerCase();
      if (tagName === 'input' || tagName === 'textarea') {
        return;
      }

      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="relative w-full sm:max-w-sm md:max-w-md">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#767066]"
        aria-hidden="true"
      />

      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search notes, content, or tags..."
        aria-label="Search notes"
        className="w-full rounded-xl border border-[#DFD9CC] bg-[#FCFBF7] py-2.5 pr-10 pl-10 text-sm text-[#1E1B18] placeholder-[#847D72] shadow-2xs transition-colors focus:border-[#1F4D42] focus:bg-white focus:outline-none"
      />

      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#767066] hover:bg-[#EFECE4] hover:text-[#1E1B18]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-[#DFD9CC] bg-[#F3F0E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#767066] sm:inline-block">
          /
        </kbd>
      )}
    </div>
  );
}

export default SearchBar;
