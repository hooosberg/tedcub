import React, { useContext, useMemo, useState } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy, ExternalLink } from "lucide-react";
import { isLikelyLocalFilePath } from "../plugins/artifact-extractor";
import {
  InlineArtifactImage,
  InlineFileLink,
  isImageFilePath,
  rewriteBareLocalPathsForDisplay,
} from "../utils/file-link";
import { splitStreamTokens } from "../utils/streaming-motion";

const InTableContext = React.createContext(false);

function safeMarkdownUrlTransform(url: string): string {
  const trimmed = (url || "").trim();
  if (
    trimmed.startsWith("file://") ||
    trimmed.startsWith("/api/uploads/") ||
    trimmed.startsWith("/api/artifacts/raw") ||
    trimmed.startsWith("~/")
  ) {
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

function hasImageDescendant(node: React.ReactNode): boolean {
  if (!node) return false;
  if (Array.isArray(node)) return node.some(hasImageDescendant);
  if (React.isValidElement<{ children?: React.ReactNode; src?: string }>(node)) {
    if (node.type === "img" || node.type === InlineArtifactImage || typeof node.props.src === "string") {
      return true;
    }
    return hasImageDescendant(node.props.children);
  }
  return false;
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

const FADE_SKIP_TAGS = new Set(["pre", "code", "a", "svg", "math", "script", "style"]);

interface HastNodeLike {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNodeLike[];
}

const STREAM_FADE_TAIL_CHARS = 32;

/**
 * Rehype plugin used strictly while streaming: keeps prefix text as plain nodes
 * and only splits the trailing ~32 chars into soft-fading inline spans,
 * preventing O(N) animated DOM span churn inside long streaming paragraphs.
 */
function rehypeStreamTokenFade() {
  return (tree: HastNodeLike) => {
    let totalChars = 0;
    const countChars = (node: HastNodeLike) => {
      if (!node.children || node.children.length === 0) return;
      if (node.type === "element" && node.tagName && FADE_SKIP_TAGS.has(node.tagName)) return;
      for (const child of node.children) {
        if (child.type === "text" && typeof child.value === "string") {
          totalChars += child.value.length;
        } else {
          countChars(child);
        }
      }
    };
    countChars(tree);

    const tailCutoff = Math.max(0, totalChars - STREAM_FADE_TAIL_CHARS);
    let cursor = 0;

    const visit = (node: HastNodeLike) => {
      if (!node.children || node.children.length === 0) return;
      if (node.type === "element" && node.tagName && FADE_SKIP_TAGS.has(node.tagName)) {
        return;
      }

      const nextChildren: HastNodeLike[] = [];
      let changed = false;

      for (const child of node.children) {
        if (child.type === "text" && typeof child.value === "string") {
          const start = cursor;
          const end = start + child.value.length;
          cursor = end;

          if (end <= tailCutoff || !child.value.trim()) {
            nextChildren.push(child);
            continue;
          }

          changed = true;
          const localCut = Math.max(0, tailCutoff - start);
          if (localCut > 0) {
            nextChildren.push({ type: "text", value: child.value.slice(0, localCut) });
          }
          for (const token of splitStreamTokens(child.value.slice(localCut))) {
            if (!token.trim()) {
              nextChildren.push({ type: "text", value: token });
            } else {
              nextChildren.push({
                type: "element",
                tagName: "span",
                properties: { className: ["stream-token-fade"] },
                children: [{ type: "text", value: token }],
              });
            }
          }
        } else {
          visit(child);
          nextChildren.push(child);
        }
      }

      if (changed) {
        node.children = nextChildren;
      }
    };

    visit(tree);
  };
}

/**
 * Splits streaming markdown on blank-line block boundaries outside fenced code blocks,
 * keeping loose lists and blockquotes intact so completed blocks stay memoized (O(1) per frame).
 */
function splitStreamingMarkdownBlocks(markdown: string): string[] {
  if (!markdown) return [];
  if (/^\[[^\]]+\]:\s/m.test(markdown)) return [markdown];

  const lines = markdown.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let sawBlankSinceContent = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        if (sawBlankSinceContent && current.length > 0) {
          blocks.push(current.join("\n"));
          current = [];
          sawBlankSinceContent = false;
        }
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        inFence = false;
      }
      current.push(line);
      continue;
    }

    if (inFence) {
      current.push(line);
      continue;
    }

    if (line.trim() === "") {
      if (current.length > 0) {
        sawBlankSinceContent = true;
      }
      continue;
    }

    if (sawBlankSinceContent && current.length > 0) {
      const isContinuation = /^ {0,3}(?:[-*+]|\d+[.)]|>)\s/.test(line);
      if (!isContinuation) {
        blocks.push(current.join("\n"));
        current = [];
      } else {
        current.push("");
      }
      sawBlankSinceContent = false;
    }

    current.push(line);
  }

  if (current.length > 0) {
    blocks.push(current.join("\n"));
  }

  return blocks.length > 0 ? blocks : [markdown];
}

const STATIC_REHYPE_PLUGINS = [[rehypeHighlight, { detect: false, ignoreMissing: true }]] as never;
const STREAMING_REHYPE_PLUGINS = [
  [rehypeHighlight, { detect: false, ignoreMissing: true }],
  rehypeStreamTokenFade,
] as never;

function MarkdownTableCell({
  children,
  ...props
}: React.ComponentPropsWithoutRef<"td">) {
  const plain = extractNodePlainText(children).trim();
  const isProseCell =
    plain.length >= 22 &&
    /\s|[\u4e00-\u9fff]/.test(plain) &&
    !/^(https?:\/\/|file:\/\/|\/Users\/|~\/)/i.test(plain);

  return (
    <td
      {...props}
      className={`${props.className || ""} ${isProseCell ? "chat-table-cell-prose" : ""}`.trim()}
    >
      {children}
    </td>
  );
}

function MarkdownCode({
  className,
  children,
  softWrap,
  onDark,
  onOpenArtifact,
  ...props
}: React.ComponentPropsWithoutRef<"code"> & {
  softWrap: boolean;
  onDark: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const inTable = useContext(InTableContext);
  const rawStr = String(children).trim();
  const isBlock = Boolean(className) || String(children).includes("\n");
  if (!isBlock) {
    if (isLikelyLocalFilePath(rawStr)) {
      if (isImageFilePath(rawStr)) {
        return (
          <InlineArtifactImage
            targetPath={rawStr}
            inTable={inTable}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      }
      if (onOpenArtifact) {
        return (
          <InlineFileLink
            targetPath={rawStr}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      }
    }
    return (
      <code
        className={`inline-code ${
          inTable
            ? rawStr.length <= 24
              ? "whitespace-nowrap"
              : "break-words"
            : "break-words [overflow-wrap:anywhere]"
        }`}
        {...props}
      >
        {children}
      </code>
    );
  }
  return (
    <CodeBlock className={className} softWrap={softWrap}>
      {children}
    </CodeBlock>
  );
}

function MarkdownLink({
  href,
  children,
  onDark,
  onOpenArtifact,
}: {
  href?: string;
  children?: React.ReactNode;
  onDark: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const inTable = useContext(InTableContext);
  const labelText = extractNodePlainText(children).trim();
  const containsImage = hasImageDescendant(children);

  if (!containsImage) {
    const localHref = href && isLikelyLocalFilePath(href) ? href : "";
    const localLabel = !localHref && isLikelyLocalFilePath(labelText) ? labelText : "";
    const localTarget = localHref || localLabel;

    if (localTarget) {
      if (isImageFilePath(localTarget)) {
        return (
          <InlineArtifactImage
            targetPath={localTarget}
            label={localHref ? labelText : undefined}
            inTable={inTable}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      }
      if (onOpenArtifact) {
        return (
          <InlineFileLink
            targetPath={localTarget}
            label={localHref ? labelText : undefined}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      }
    }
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
}

function MarkdownImage({
  src,
  alt,
  onDark,
  onOpenArtifact,
}: {
  src?: string;
  alt?: string;
  onDark: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const inTable = useContext(InTableContext);
  if (!src) return null;
  return (
    <InlineArtifactImage
      targetPath={src}
      alt={alt}
      inTable={inTable}
      onDark={onDark}
      onOpenArtifact={onOpenArtifact}
    />
  );
}

const MarkdownSegment = React.memo(function MarkdownSegment({
  text,
  streaming,
  softWrap,
  onDark,
  onOpenArtifact,
}: {
  text: string;
  streaming: boolean;
  softWrap: boolean;
  onDark: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const components = useMemo(
    () => ({
      pre({ children }: { children?: React.ReactNode }) {
        return <>{children}</>;
      },
      table({ children }: { children?: React.ReactNode }) {
        return (
          <div className="chat-table-scroll my-2.5 max-w-full overflow-x-auto rounded-xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <InTableContext.Provider value={true}>
              <table>{children}</table>
            </InTableContext.Provider>
          </div>
        );
      },
      td(props: React.ComponentPropsWithoutRef<"td">) {
        return <MarkdownTableCell {...props} />;
      },
      code(props: React.ComponentPropsWithoutRef<"code">) {
        return (
          <MarkdownCode
            {...props}
            softWrap={softWrap}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      },
      a({ href, children }: { href?: string; children?: React.ReactNode }) {
        return (
          <MarkdownLink
            href={href}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          >
            {children}
          </MarkdownLink>
        );
      },
      img({ src, alt }: { src?: string; alt?: string }) {
        return (
          <MarkdownImage
            src={src}
            alt={alt}
            onDark={onDark}
            onOpenArtifact={onOpenArtifact}
          />
        );
      },
    }),
    [softWrap, onDark, onOpenArtifact],
  );

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={streaming ? STREAMING_REHYPE_PLUGINS : STATIC_REHYPE_PLUGINS}
      urlTransform={safeMarkdownUrlTransform}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
});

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

  const blocks = useMemo(
    () => (streaming ? splitStreamingMarkdownBlocks(preparedText) : [preparedText]),
    [preparedText, streaming],
  );

  return (
    <div
      className={`chat-markdown min-w-0 max-w-full ${
        onDark ? "chat-markdown--on-dark" : ""
      } ${softWrap ? "break-words [overflow-wrap:anywhere]" : ""}`}
    >
      {blocks.map((blockText, idx) => (
        <MarkdownSegment
          key={streaming ? `sb_${idx}` : "static"}
          text={blockText}
          streaming={streaming}
          softWrap={softWrap}
          onDark={onDark}
          onOpenArtifact={onOpenArtifact}
        />
      ))}
      {streaming && <span className="chat-typing-cursor" aria-hidden="true" />}
    </div>
  );
});
