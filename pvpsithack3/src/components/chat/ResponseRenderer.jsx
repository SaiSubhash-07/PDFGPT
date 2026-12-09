import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { Check, Copy } from 'lucide-react';

const MATH_SAFE_SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code || []), ['className']],
    span: [...(defaultSchema.attributes?.span || []), ['className'], ['style']],
    div: [...(defaultSchema.attributes?.div || []), ['className']],
  },
};

function CodeBlock({ inline, className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const rawText = String(children);
  const codeText = rawText.replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const isInline = inline !== undefined ? Boolean(inline) : !langMatch && !rawText.includes('\n');

  if (isInline) {
    return (
      <code
        className="px-1.5 py-0.5 rounded bg-[#E8D8CA]/60 dark:bg-[#2D2923] text-[var(--ink)] text-[0.86em] font-mono border border-[var(--border-neutral)]"
        {...props}
      >
        {children}
      </code>
    );
  }

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3.5 rounded-2xl overflow-hidden border border-[var(--border-neutral)] bg-[#171714] text-[#F1E5DA] shadow-lg">
      <div className="flex items-center justify-between px-4 py-2 bg-[#221F1B] border-b border-white/10 text-xs text-[#E8D8CA]">
        <span className="uppercase tracking-wider font-mono text-[11px] font-semibold">
          {langMatch ? langMatch[1] : 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-[#F1E5DA] hover:text-[#D95732] transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs sm:text-[13px] leading-relaxed text-[#F1E5DA]">
        <code className={className} {...props}>
          {codeText}
        </code>
      </pre>
    </div>
  );
}

/**
 * Clean, flat, distortion-free ResponseRenderer supporting GFM tables, fenced code blocks,
 * KaTeX equations, sanitized Markdown, and interactive [Source N] citation chips.
 */
function normalizeMathDelimiters(raw) {
  if (!raw) return '';
  // Protect fenced and inline code from math normalization
  const codeSegments = [];
  const placeholderPrefix = '__CODE_SEG_';
  const protectedText = raw.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (match) => {
    const idx = codeSegments.length;
    codeSegments.push(match);
    return `${placeholderPrefix}${idx}__`;
  });

  let normalized = protectedText
    // Standard LaTeX display brackets \[ ... \]
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr) => `\n$$\n${expr.trim()}\n$$\n`)
    // Standard LaTeX inline parens \( ... \)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, expr) => `$${expr.trim()}$`)
    // Common LLM fallback: standalone [ \command ... ] on its own block (never [Source N])
    .replace(
      /(^|\n)\[\s*(\\(?:text|frac|sum|prod|int|alpha|beta|gamma|delta|theta|lambda|mu|sigma|omega|mathbb|mathcal|left|right|sqrt|lim|log|exp|mathbf|mathrm|dot|hat|bar|tilde|begin)[\s\S]*?)\s*\](?=\s*(?:\n|$))/g,
      (_, lead, expr) => `${lead}$$\n${expr.trim()}\n$$\n`
    )
    // Inline bracketed LaTeX like [ \text{RRF}(d) = ... ] when clearly containing LaTeX macros and not [Source N]
    .replace(
      /\[\s*(\\(?:text|frac|sum|prod|int|alpha|beta|gamma|delta|theta|lambda|mu|sigma|omega|mathbb|mathcal|left|right|sqrt|lim|log|exp|mathbf|mathrm|dot|hat|bar|tilde)[^[\]]+)\]/g,
      (_, expr) => `$$${expr.trim()}$$`
    );

  return normalized.replace(/__CODE_SEG_(\d+)__/g, (_, idx) => codeSegments[Number(idx)] ?? '');
}

export function ResponseRenderer({ content, citations = [], onCitationClick }) {
  const processed = useMemo(() => {
    if (!content) return '';
    return normalizeMathDelimiters(content).replace(
      /\[Source\s+(\d+)\]/gi,
      (full, num) => `[${full}](#source-${num})`
    );
  }, [content]);

  return (
    <div className="prose prose-sm sm:prose-base max-w-none text-[var(--ink)] prose-headings:font-display prose-headings:text-[var(--ink)] prose-headings:mt-4 prose-headings:mb-2 prose-p:text-[var(--ink)] prose-p:leading-[1.72] prose-li:text-[var(--ink)] prose-strong:text-[var(--ink)] prose-a:text-[#D95732] prose-blockquote:font-editorial prose-blockquote:italic prose-blockquote:border-l-2 prose-blockquote:border-[#D95732] prose-blockquote:pl-4 prose-blockquote:text-[var(--ink-secondary)]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, [rehypeSanitize, MATH_SAFE_SCHEMA]]}
        components={{
          code: CodeBlock,
          table: ({ children, ...props }) => (
            <div className="my-3 overflow-x-auto rounded-2xl border border-[var(--border-neutral)] bg-[var(--surface-card)]">
              <table className="w-full text-xs sm:text-sm border-collapse text-left" {...props}>
                {children}
              </table>
            </div>
          ),
          th: ({ children, ...props }) => (
            <th
              className="px-3.5 py-2.5 font-display font-bold text-[var(--ink)] bg-[#FAF5EF] dark:bg-[#221F1B] border-b border-[var(--border-neutral)]"
              {...props}
            >
              {children}
            </th>
          ),
          td: ({ children, ...props }) => (
            <td className="px-3.5 py-2.5 text-[var(--ink)] border-b border-[var(--border-neutral)]" {...props}>
              {children}
            </td>
          ),
          a: ({ href, children, ...props }) => {
            if (href && href.startsWith('#source-')) {
              const idx = Number(href.replace('#source-', '')) - 1;
              const cit = citations[idx];
              return (
                <button
                  type="button"
                  onClick={() => cit && onCitationClick?.(cit, idx)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-md text-xs font-semibold bg-[#D95732]/12 text-[#D95732] border border-[#D95732]/30 hover:bg-[#D95732]/20 transition-colors cursor-pointer align-baseline"
                  title={cit ? `${cit.document_title} — Page ${cit.page_number}` : 'Source reference'}
                >
                  {children}
                </button>
              );
            }
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
                {children}
              </a>
            );
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
