import type { ChatMessage } from "../api";

export interface ExtractedArtifact {
  /** Path or /api/uploads/... URL used for preview & reveal */
  path: string;
  label: string;
  ext: string;
  source: "attachment" | "markdown-link" | "text-path" | "tool-step";
}

const KNOWN_FILE_EXTS = new Set([
  ".md", ".markdown", ".mdx", ".html", ".htm",
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".avif",
  ".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx", ".ppt", ".rtf",
  ".json", ".jsonl", ".csv", ".tsv", ".txt", ".log", ".srt", ".vtt", ".ass", ".ssa", ".lrc", ".sub",
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".py", ".rb", ".swift", ".go", ".rs", ".java", ".kt", ".c", ".cpp", ".h", ".hpp", ".cs", ".php",
  ".sh", ".zsh", ".bash", ".sql", ".css", ".scss", ".less", ".xml", ".plist", ".yaml", ".yml", ".toml", ".ini", ".conf",
  ".vue", ".svelte", ".astro", ".diff", ".patch",
  ".zip", ".tar", ".gz", ".tgz", ".7z", ".rar", ".dmg", ".pkg",
  ".mp4", ".mov", ".webm", ".m4v", ".mkv", ".avi", ".ogv",
  ".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac",
]);

function getExt(p: string): string {
  const clean = p.split(/[?#]/)[0];
  const base = clean.split(/[\\/]/).pop() || "";
  const idx = base.lastIndexOf(".");
  if (idx <= 0 || idx === base.length - 1) return "";
  return base.slice(idx).toLowerCase();
}

function getBaseName(p: string): string {
  const clean = p.split(/[?#]/)[0].replace(/[\\/]+$/, "");
  return clean.split(/[\\/]/).pop() || clean;
}

export function isLikelyLocalFilePath(raw: string): boolean {
  const s = raw.trim();
  if (!s || /[\r\n]/.test(s)) return false;
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return false;
  if (s.startsWith("file://")) return s.length <= 2048;
  let decoded = s;
  if (s.includes("%")) {
    try {
      decoded = decodeURIComponent(s);
    } catch {
      decoded = s;
    }
  }
  if (decoded.length > 1024) return false;
  if (decoded.startsWith("/api/uploads/")) return true;
  if (
    decoded.startsWith("~/") ||
    decoded.startsWith("/Users/") ||
    decoded.startsWith("/tmp/") ||
    decoded.startsWith("/private/tmp/") ||
    decoded.startsWith("/var/") ||
    /^[a-zA-Z]:[\\/]/.test(decoded)
  ) {
    const ext = getExt(decoded);
    return Boolean(ext && KNOWN_FILE_EXTS.has(ext));
  }
  return false;
}

export function normalizeArtifactPath(raw: string): string {
  let s = raw.trim().replace(/^["'`(<【「]+/, "").replace(/["'`)>】」。，,.;:]+$/, "");
  if (s.startsWith("file://")) {
    try {
      s = decodeURIComponent(s.replace(/^file:\/\//, ""));
    } catch {
      s = s.replace(/^file:\/\//, "");
    }
    if (/^\/[a-zA-Z]:[\\/]/.test(s)) {
      s = s.slice(1);
    }
  }
  // Strip optional :line or #L12 suffix
  s = s.replace(/#L\d+(-L\d+)?$/i, "").replace(/:\d+(:\d+)?$/, "");
  return s.trim();
}

function isInternalNoisyArtifactPath(norm: string, source: ExtractedArtifact["source"]): boolean {
  const lower = norm.replace(/\\/g, "/").toLowerCase();
  if (
    lower.includes("/.gemini/antigravity/brain/") ||
    lower.includes("/.system_generated/") ||
    lower.includes("/.tedcub/") ||
    lower.includes("/node_modules/")
  ) {
    return true;
  }
  if (source === "tool-step") {
    if (
      lower.startsWith("/tmp/") ||
      lower.startsWith("/private/tmp/") ||
      lower.startsWith("/var/folders/") ||
      lower.includes("/appdata/local/temp/")
    ) {
      return true;
    }
    const base = getBaseName(norm).toLowerCase();
    if (base === "output.txt" || base === "transcript.jsonl" || base === "transcript_full.jsonl") {
      return true;
    }
  }
  return false;
}

export function extractArtifactsFromMessage(msg: ChatMessage): ExtractedArtifact[] {
  const found: ExtractedArtifact[] = [];
  const seen = new Set<string>();

  const push = (rawPath: string, source: ExtractedArtifact["source"], labelOverride?: string) => {
    const norm = normalizeArtifactPath(rawPath);
    if (!norm) return;
    if (source !== "attachment" && isInternalNoisyArtifactPath(norm, source)) return;
    const key = norm.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push({
      path: norm,
      label: labelOverride || getBaseName(norm),
      ext: getExt(norm),
      source,
    });
  };

  // 1. Message attachments
  if (msg.attachments) {
    for (const att of msg.attachments) {
      if (att.kind === "folder") continue;
      const target = att.localPath || att.url;
      if (target) {
        push(target, "attachment", att.name);
      }
    }
  }

  const text = msg.content || "";

  // 2. Markdown file:// links: [label](file:///path/to/file.md)
  const fileLinkRe = /\[([^\]]+)\]\((file:\/\/[^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = fileLinkRe.exec(text)) !== null) {
    const norm = normalizeArtifactPath(m[2]);
    if (norm) push(norm, "markdown-link", m[1] || getBaseName(norm));
  }

  // 3. Inline backtick paths or plain absolute paths (/Users/..., C:\..., ~/...)
  const pathRe = /(?:`([^`\n]+)`|((?:~\/|\/Users\/|\/tmp\/|\/private\/tmp\/|\/var\/|[A-Za-z]:[\\/])[^\s`"'()<>，。；：、！？\]】]+))/g;
  while ((m = pathRe.exec(text)) !== null) {
    const candidate = (m[1] || m[2] || "").trim();
    const norm = normalizeArtifactPath(candidate);
    if (isLikelyLocalFilePath(norm)) {
      push(norm, "text-path");
    }
  }

  // 4. Tool step details (e.g. write_file / edit_file / read_file output paths)
  // Skip ephemeral OS scratch paths so transient CLI test files don't pollute artifact chips.
  if (msg.meta?.steps) {
    for (const step of msg.meta.steps) {
      if (step.kind !== "tool") continue;
      const hay = `${step.detail || ""} ${step.outputPreview || ""}`;
      const stepPathRe = /((?:~\/|\/Users\/|\/tmp\/|\/private\/tmp\/|[A-Za-z]:[\\/])[^\s`"'()<>，。；：、！？\]】]+)/g;
      while ((m = stepPathRe.exec(hay)) !== null) {
        const norm = normalizeArtifactPath(m[1]);
        const lowerNorm = norm.replace(/\\/g, "/").toLowerCase();
        if (
          lowerNorm.startsWith("/tmp/") ||
          lowerNorm.startsWith("/private/tmp/") ||
          lowerNorm.startsWith("/var/folders/") ||
          lowerNorm.includes("/appdata/local/temp/")
        ) {
          continue;
        }
        if (isLikelyLocalFilePath(norm)) {
          push(norm, "tool-step");
        }
      }
    }
  }

  return found;
}
