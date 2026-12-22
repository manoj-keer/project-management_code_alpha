export type ClassValue = string | number | null | undefined | false | ClassValue[];

/**
 * Joins truthy class name values into a single space-delimited string.
 */
export function cn(...inputs: ClassValue[]): string {
  const classes: string[] = [];

  for (const input of inputs) {
    if (!input) continue;
    if (Array.isArray(input)) {
      const nested = cn(...input);
      if (nested) classes.push(nested);
    } else if (typeof input === 'string' || typeof input === 'number') {
      const trimmed = String(input).trim();
      if (trimmed) classes.push(trimmed);
    }
  }

  return classes.join(' ');
}
