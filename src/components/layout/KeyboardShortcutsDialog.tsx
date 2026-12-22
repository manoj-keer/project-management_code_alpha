import { Button, Dialog } from '../ui';

interface KeyboardShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: ['⌘', 'K'], alt: ['Ctrl', 'K'], label: 'Open workspace search' },
  { keys: ['['], label: 'Collapse or expand sidebar' },
  { keys: ['Esc'], label: 'Close open dialog or menu' },
  { keys: ['↑', '↓'], label: 'Move through search results' },
  { keys: ['Enter'], label: 'Open highlighted search result' },
];

export function KeyboardShortcutsDialog({ open, onClose }: KeyboardShortcutsDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      description="Navigate Taskora quickly using your keyboard."
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <ul className="divide-y divide-line">
        {SHORTCUTS.map((shortcut) => (
          <li
            key={shortcut.label}
            className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
          >
            <span className="text-[14px] text-ink">{shortcut.label}</span>
            <div className="flex items-center gap-1 shrink-0">
              {shortcut.keys.map((key) => (
                <kbd
                  key={key}
                  className="inline-flex min-w-[26px] items-center justify-center rounded-[6px] border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink"
                >
                  {key}
                </kbd>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
