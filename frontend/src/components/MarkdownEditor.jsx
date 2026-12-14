import { useRef, useState } from 'react';
import {
  Bold,
  Code,
  Edit3,
  Eye,
  FileCode2,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
} from 'lucide-react';
import MarkdownPreview from './MarkdownPreview';

const MARKDOWN_ACTIONS = [
  { label: 'Heading 1', icon: Heading1, prefix: '# ', placeholder: 'Heading' },
  { label: 'Heading 2', icon: Heading2, prefix: '## ', placeholder: 'Subheading' },
  { label: 'Bold', icon: Bold, prefix: '**', suffix: '**', placeholder: 'bold text' },
  { label: 'Italic', icon: Italic, prefix: '*', suffix: '*', placeholder: 'italic text' },
  { label: 'Bullet list', icon: List, prefix: '- ', placeholder: 'List item' },
  { label: 'Numbered list', icon: ListOrdered, prefix: '1. ', placeholder: 'First item' },
  { label: 'Inline code', icon: Code, prefix: '`', suffix: '`', placeholder: 'code' },
  {
    label: 'Code block',
    icon: FileCode2,
    prefix: '```\n',
    suffix: '\n```',
    placeholder: 'code block',
  },
];

/**
 * Reusable Markdown editor supporting Edit and Preview modes while preserving
 * the exact underlying Markdown text across mode switches.
 */
function MarkdownEditor({
  id = 'note-content',
  value,
  onChange,
  disabled = false,
  placeholder = 'Write your note in Markdown (# Heading, **bold**, - list, `code`)...',
  rows = 6,
}) {
  const [mode, setMode] = useState('edit');
  const textareaRef = useRef(null);

  const applySnippet = ({ prefix, suffix = '', placeholder: sample }) => {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;

    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || sample;

    const before = value.slice(0, start);
    const after = value.slice(end);
    const needsLeadingNewline =
      !suffix && before.length > 0 && !before.endsWith('\n') ? '\n' : '';

    const insertion = `${needsLeadingNewline}${prefix}${selected}${suffix}`;
    const nextValue = `${before}${insertion}${after}`;

    onChange(nextValue);

    const cursorStart = before.length + needsLeadingNewline.length + prefix.length;
    const cursorEnd = cursorStart + selected.length;

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  return (
    <div>
      {/* Header row: Content label + Edit / Preview switch */}
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-xs font-semibold tracking-wide text-[#5C564D] uppercase"
        >
          Content (Markdown)
        </label>

        <div
          role="tablist"
          aria-label="Editor mode"
          className="inline-flex rounded-xl border border-[#DFD9CC] bg-[#EFECE4] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            onClick={() => setMode('edit')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              mode === 'edit'
                ? 'bg-[#FCFBF7] text-[#1E1B18] shadow-2xs'
                : 'text-[#676158] hover:text-[#1E1B18]'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            onClick={() => setMode('preview')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              mode === 'preview'
                ? 'bg-[#FCFBF7] text-[#1E1B18] shadow-2xs'
                : 'text-[#676158] hover:text-[#1E1B18]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {mode === 'edit' ? (
        <div className="overflow-hidden rounded-xl border border-[#DFD9CC] bg-white focus-within:border-[#1F4D42]">
          {/* Formatting helper bar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-[#EAE5DA] bg-[#F8F6F0] px-2.5 py-1.5">
            {MARKDOWN_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => applySnippet(action)}
                  title={action.label}
                  aria-label={action.label}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#565047] transition-colors hover:bg-[#EAE5DA] hover:text-[#1E1B18] disabled:opacity-50"
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
            <span className="ml-auto hidden text-[11px] text-[#767066] sm:inline">
              Markdown syntax supported
            </span>
          </div>

          <textarea
            ref={textareaRef}
            id={id}
            rows={rows}
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            className="w-full resize-y bg-white px-4 py-3 font-mono text-sm leading-relaxed text-[#1E1B18] placeholder-[#948D82] focus:outline-none disabled:opacity-60"
          />
        </div>
      ) : (
        <div
          aria-label="Markdown preview"
          className="min-h-[188px] max-h-[300px] overflow-y-auto rounded-xl border border-[#DFD9CC] bg-white px-4 py-3.5"
        >
          <MarkdownPreview content={value} />
        </div>
      )}
    </div>
  );
}

export default MarkdownEditor;
