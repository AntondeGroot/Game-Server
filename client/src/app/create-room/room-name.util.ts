const MIN_LENGTH = 3;

/** The names that are not in use; like the server, this ignores case. */
export function withoutTaken(names: string[], taken: string[]): string[] {
  const excluded = new Set(taken.map(comparable));
  return names.filter((name) => !excluded.has(comparable(name)));
}

/** The translation key of what is wrong with the name, or undefined when it is fine. */
export function nameProblem(name: string, taken: string[]): string | undefined {
  if (name.trim().length < MIN_LENGTH) return 'errRoomNameTooShort';
  if (!withoutTaken([name], taken).length) return 'errRoomNameExists';
  return undefined;
}

function comparable(name: string): string {
  return name.trim().toLowerCase();
}
