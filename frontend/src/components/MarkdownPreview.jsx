import ReactMarkdown from 'react-markdown';
import {
  SAFE_MARKDOWN_ELEMENTS,
  sanitizeMarkdownUrl,
} from '../utils/markdownSecurity.js';

const buildMarkdownComponents = (compact) => ({
  h1: ({ children }) => (
    <h1
      className={
        compact
          ? 'mb-1 text-base font-semibold leading-snug text-[#1E1B18]'
          : 'mt-3 mb-2 border-b border-[#E7E2D8] pb-1 text-xl font-semibold text-[#1E1B18] first:mt-0'
      }
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2
      className={
        compact
          ? 'mb-1 text-sm font-semibold leading-snug text-[#1E1B18]'
          : 'mt-3 mb-1.5 text-lg font-semibold text-[#1E1B18] first:mt-0'
      }
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3
      className={
        compact
          ? 'mb-1 text-sm font-semibold text-[#2E2A24]'
          : 'mt-2.5 mb-1 text-base font-semibold text-[#1E1B18] first:mt-0'
      }
    >
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p
      className={
        compact
          ? 'mb-1.5 text-sm leading-relaxed text-[#3A352F] last:mb-0'
          : 'mb-2.5 text-sm leading-relaxed text-[#2C2823] last:mb-0'
      }
    >
      {children}
    </p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-[#1E1B18]">{children}</strong>
  ),
  em: ({ children }) => <em className="italic text-[#3A352F]">{children}</em>,
  ul: ({ children }) => (
    <ul
      className={
        compact
          ? 'mb-1.5 list-disc space-y-0.5 pl-4 text-sm text-[#3A352F] last:mb-0'
          : 'mb-2.5 list-disc space-y-1 pl-5 text-sm text-[#2C2823] last:mb-0'
      }
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol
      className={
        compact
          ? 'mb-1.5 list-decimal space-y-0.5 pl-4 text-sm text-[#3A352F] last:mb-0'
          : 'mb-2.5 list-decimal space-y-1 pl-5 text-sm text-[#2C2823] last:mb-0'
      }
    >
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-[#1F4D42]/45 pl-3 text-sm italic text-[#565047]">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-[#1E1B18]/8 px-1.5 py-0.5 font-mono text-[0.84em] text-[#1F4D42]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre
      className={
        compact
          ? 'my-1.5 overflow-x-auto rounded-lg bg-[#211E1A] px-2.5 py-2 font-mono text-xs leading-relaxed text-[#F5F1E8] [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs [&_code]:text-inherit'
          : 'my-2.5 overflow-x-auto rounded-xl bg-[#211E1A] p-3.5 font-mono text-xs leading-relaxed text-[#F5F1E8] [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs [&_code]:text-inherit'
      }
    >
      {children}
    </pre>
  ),
  a: ({ href, children }) => {
    const safeHref = sanitizeMarkdownUrl(href, 'href');
    if (!safeHref) {
      return (
        <span
          title="Blocked unsafe URL"
          className="text-[#8E3524] line-through decoration-[#C4572D]/60"
        >
          {children}
        </span>
      );
    }

    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-[#1F4D42] underline underline-offset-2 hover:text-[#163A31]"
      >
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    const safeSrc = sanitizeMarkdownUrl(src, 'src');
    if (!safeSrc) {
      return (
        <span className="text-xs italic text-[#8E3524]">
          [Blocked unsafe image{alt ? `: ${alt}` : ''}]
        </span>
      );
    }

    return (
      <img
        src={safeSrc}
        alt={typeof alt === 'string' ? alt : ''}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={
          compact
            ? 'my-1.5 max-h-28 rounded-lg border border-[#E2DDD2] object-contain'
            : 'my-2 max-h-64 rounded-xl border border-[#E2DDD2] object-contain'
        }
      />
    );
  },
  hr: () => <hr className="my-3 border-[#E2DDD2]" />,
});

/**
 * Safely renders Markdown without allowing arbitrary HTML, inline event handlers,
 * or unsafe URL schemes (`javascript:`, `data:`, `vbscript:`, etc.).
 */
function MarkdownPreview({
  content,
  compact = false,
  emptyMessage = 'Nothing to preview yet. Switch to Edit mode to write Markdown.',
}) {
  if (!content || !content.trim()) {
    return <p className="text-sm italic text-[#847D72]">{emptyMessage}</p>;
  }

  return (
    <div className="min-w-0 break-words">
      <ReactMarkdown
        skipHtml
        allowedElements={SAFE_MARKDOWN_ELEMENTS}
        urlTransform={sanitizeMarkdownUrl}
        components={buildMarkdownComponents(compact)}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownPreview;
