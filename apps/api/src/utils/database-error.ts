export function databaseErrorMessages(error: unknown): string[] {
  const messages: string[] = [];
  let current = error;

  for (let depth = 0; current instanceof Error && depth < 5; depth++) {
    messages.push(current.message);
    current = current.cause;
  }

  return messages;
}

export function uniqueViolationTarget(error: unknown): string | null {
  for (const message of databaseErrorMessages(error)) {
    const match = message.match(/UNIQUE constraint failed:([^\n]*)/i);
    if (match) {
      return match[1]!.trim();
    }
  }

  return null;
}

export function databaseErrorIncludes(error: unknown, value: string) {
  return databaseErrorMessages(error).some((message) =>
    message.includes(value),
  );
}
