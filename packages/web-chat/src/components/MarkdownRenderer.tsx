import React, { useMemo, useState } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy, ExternalLink } from "lucide-react";
import { isLikelyLocalFilePath, normalizeArtifactPath } from "../plugins/artifact-extractor";
import {
  getCleanFileName,
  InlineFileLink,
  rewriteBareLocalPathsForDisplay,
} from "../utils/file-link";

function safeMarkdownUrlTransform(url: string): string {
  const trimmed = (url || "").trim();
  if (trimmed.startsWith("file://") || trimmed.startsWith("/api/uploads/")) {
    return trimmed;
  }
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    isLikelyLocalFilePath(trimmed)
  ) {
    return trimmed;
  }
  return defaultUrlTransform(trimmed);
}

function extractNodePlainText(node: React.ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractNodePlainText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodePlainText(node.props.children);
  }
  return "";
}

function CodeBlock({
  className,
  children,
  softWrap = false,
}: {
  className?: string;
  children?: React.ReactNode;
  softWrap?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const langMatch = /language-([\w-]+)/.exec(className || "");
  const language = langMatch?.[1] || "";

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(extractNodePlainText(children));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="my-2.5 max-w-full min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/90 text-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200/70 bg-slate-100/70 px-3 py-1.5 text-[11px] text-slate-500">
        <span className="truncate font-mono uppercase tracking-wide">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-slate-500 transition hover:bg-white hover:text-slate-800"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "已复制" : "复制"}</span>
        </button>
      </div>
      <pre
        className={`max-w-full p-3 text-xs leading-relaxed ${
          softWrap
            ? "whitespace-pre-wrap break-words [overflow-wrap:anywhere] overflow-x-hidden"
            : "overflow-x-auto"
        }`}
      >
        <code
          className={`${className || ""} ${
            softWrap ? "whitespace-pre-wrap break-words [overflow-wrap:anywhere]" : ""
          }`}
        >
          {children}
        </code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  text,
  streaming = false,
  softWrap = false,
  onDark = false,
  onOpenArtifact,
}: {
  text: string;
  streaming?: boolean;
  softWrap?: boolean;
  onDark?: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const preparedText = useMemo(
    () => (onOpenArtifact ? rewriteBareLocalPathsForDisplay(text) : text),
    [text, Boolean(onOpenArtifact)],
  );

  return (
    <div
      className={`chat-markdown min-w-0 max-w-full ${
        onDark ? "chat-markdown--on-dark" : ""
      } ${softWrap ? "break-words [overflow-wrap:anywhere]" : ""}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        urlTransform={safeMarkdownUrlTransform}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          table({ children }) {
            return (
              <div className="my-2 max-w-full overflow-x-auto">
                <table>{children}</table>
              </div>
            );
          },
          code({ className, children, ...props }) {
            const rawStr = String(children).trim();
            const isBlock = Boolean(className) || String(children).includes("\n");
            if (!isBlock) {
              if (onOpenArtifact && isLikelyLocalFilePath(rawStr)) {
                return (
                  <InlineFileLink
                    targetPath={rawStr}
                    onDark={onDark}
                    onOpenArtifact={onOpenArtifact}
                  />
                );
              }
              return (
                <code className="inline-code break-words [overflow-wrap:anywhere]" {...props}>
                  {children}
                </code>
              );
            }
            return (
              <CodeBlock className={className} softWrap={softWrap}>
                {children}
              </CodeBlock>
            );
          },
          a({ href, children }) {
            const labelText = extractNodePlainText(children).trim();
            if (href && onOpenArtifact && isLikelyLocalFilePath(href)) {
              return (
                <InlineFileLink
                  targetPath={href}
                  label={labelText}
                  onDark={onDark}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            if (onOpenArtifact && isLikelyLocalFilePath(labelText)) {
              return (
                <InlineFileLink
                  targetPath={labelText}
                  onDark={onDark}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex max-w-full items-center gap-0.5 break-all font-medium underline underline-offset-[3px] transition ${
                  onDark
                    ? "text-sky-300 decoration-sky-400/50 hover:text-sky-200"
                    : "text-blue-600 decoration-blue-300/80 hover:text-blue-800"
                }`}
              >
                <span>{children}</span>
                {href && /^https?:\/\//i.test(href) && (
                  <ExternalLink className="ml-0.5 inline h-3 w-3 shrink-0 opacity-70" />
                )}
              </a>
            );
          },
          img({ src, alt }) {
            if (!src) return null;
            if (onOpenArtifact && isLikelyLocalFilePath(src)) {
              const norm = normalizeArtifactPath(src);
              const cleanLabel = getCleanFileName(norm, alt);
              return (
                <InlineFileLink
                  targetPath={norm}
                  label={cleanLabel}
                  onDark={onDark}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            return (
              <img
                src={src}
                alt={alt || ""}
                className="my-2 max-h-64 max-w-full rounded-xl border border-slate-200/80 object-contain"
              />
            );
          },
        }}
      >
        {preparedText}
      </ReactMarkdown>
      {streaming && <span className="chat-typing-cursor" aria-hidden="true" />}
    </div>
  );
});
