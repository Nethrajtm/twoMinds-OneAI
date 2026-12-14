/**
 * Explicit allowlist of safe structural Markdown elements.
 * Raw HTML elements (script, iframe, object, embed, svg, style, form, etc.)
 * are excluded and never permitted.
 */
export const SAFE_MARKDOWN_ELEMENTS = Object.freeze([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'strong',
  'em',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'hr',
  'img',
]);

const ALLOWED_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const ALLOWED_IMAGE_PROTOCOLS = new Set(['http:', 'https:']);

// Strip ASCII control chars and leading/trailing whitespace before checking schemes
// so obfuscated schemes like "java\tscript:..." or "\u0000javascript:..." cannot bypass checks.
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/g;

/**
 * Validates and sanitizes Markdown link (`href`) and image (`src`) URLs.
 * Returns an empty string for blocked schemes (`javascript:`, `data:`, `vbscript:`,
 * `file:`, protocol-relative `//`, etc.) so unsafe URLs cannot execute.
 */
export const sanitizeMarkdownUrl = (rawUrl, attributeName = 'href') => {
  if (typeof rawUrl !== 'string') {
    return '';
  }

  const cleaned = rawUrl.replace(CONTROL_CHARS_REGEX, '').trim();
  if (!cleaned || cleaned.startsWith('//')) {
    return '';
  }

  // Allow safe in-page fragment links for anchors only.
  if (attributeName === 'href' && cleaned.startsWith('#')) {
    return cleaned;
  }

  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    return '';
  }

  const allowedSet =
    attributeName === 'src' ? ALLOWED_IMAGE_PROTOCOLS : ALLOWED_LINK_PROTOCOLS;

  if (!allowedSet.has(parsed.protocol.toLowerCase())) {
    return '';
  }

  return parsed.toString();
};
