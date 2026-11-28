// % and _ are wildcards in LIKE: a username containing them must match literally
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

// Matches the values starting with the prefix, used with ILike
export function startsWithPattern(prefix: string | null): string {
  return `${escapeLikePattern(prefix ?? '')}%`;
}
