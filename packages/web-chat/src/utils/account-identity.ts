/**
 * Shared identity-based duplicate detection helper across all multi-account providers
 * (Antigravity `agy`, Claude Code, Codex, OpenCode, Gemini Robotics API, Custom OpenAI API).
 */
export function findDuplicateAccountsByIdentity<T extends { id: string }>(
  account: T,
  allAccounts: readonly T[],
  getIdentityKey: (item: T) => string | undefined,
): T[] {
  const normalized = getIdentityKey(account)?.trim().toLowerCase();
  if (!normalized) return [];
  return allAccounts.filter((other) => {
    if (other.id === account.id) return false;
    return getIdentityKey(other)?.trim().toLowerCase() === normalized;
  });
}

export const MULTI_ACCOUNT_PROVIDER_IDS = [
  "claude-cli",
  "codex-cli",
  "opencode-cli",
  "gemini-robotics",
  "openai-compatible",
] as const;

export function isMultiAccountProviderId(
  id?: string | null,
): id is (typeof MULTI_ACCOUNT_PROVIDER_IDS)[number] {
  return Boolean(id && (MULTI_ACCOUNT_PROVIDER_IDS as readonly string[]).includes(id));
}
