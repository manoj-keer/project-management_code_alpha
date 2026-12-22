const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[inert]')) return false;
    return true;
  });
}

export function trapTabFocus(container: HTMLElement, event: KeyboardEvent): boolean {
  if (event.key !== 'Tab') return false;

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    event.preventDefault();
    container.focus();
    return true;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (event.shiftKey) {
    if (!active || !container.contains(active) || active === first || active === container) {
      event.preventDefault();
      last.focus();
      return true;
    }
  } else if (!active || !container.contains(active) || active === last) {
    event.preventDefault();
    first.focus();
    return true;
  }

  return false;
}

export function focusElementById(id: string): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(id);
  if (el && typeof el.focus === 'function') {
    el.focus();
  }
}

export function focusFirstInvalidField(orderedIds: string[]): void {
  for (const id of orderedIds) {
    if (id) {
      focusElementById(id);
      return;
    }
  }
}
