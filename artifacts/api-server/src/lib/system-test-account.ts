/**
 * Automated fixtures use reserved example domains, never real mailboxes.
 * Do not classify by display name: a real user's name may contain "Test".
 */
export function isSystemTestAccount(user: { email?: string | null }): boolean {
  const domain = user.email?.trim().toLowerCase().split("@")[1];
  return !!domain && /^(?:.*\.)?(?:example\.(?:com|org|net)|example\.invalid)$/.test(domain);
}
