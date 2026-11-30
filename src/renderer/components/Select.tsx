import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import '../styles/select.css';

export interface SelectOption<T extends string> {
  value: T;
  /** What the option shows (a status tag, an icon with a name); its value when left out. */
  label?: ReactNode;
}

interface Props<T extends string> {
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  label: string;
}

/**
 * VISION's own dropdown (Dani, 2026-11-30: the macOS one looked out of place): the choice as it
 * looks elsewhere (a status as its colored tag), in a soft menu that opens under the field.
 * Arrow keys move, Enter picks, Escape closes.
 */
export function Select<T extends string>({ value, options, onChange, label }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const show = () => {
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  };
  const pick = (next: T) => {
    setOpen(false);
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === 'Escape') setOpen(false);
    else if (event.key === 'ArrowDown') setActive((index) => Math.min(options.length - 1, index + 1));
    else if (event.key === 'ArrowUp') setActive((index) => Math.max(0, index - 1));
    else if (event.key === 'Enter' || event.key === ' ') {
      const option = options[active];
      if (option) pick(option.value);
    } else return;
    event.preventDefault();
  };

  return (
    <div className="v-select" ref={root} data-open={open}>
      <button
        type="button"
        className="v-select-field"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span className="v-select-value">{current?.label ?? value}</span>
        <ChevronDown size={14} strokeWidth={1.5} className="v-select-chevron" aria-hidden />
      </button>
      {open && (
        <div className="v-select-menu" role="listbox" id={listId} aria-label={label}>
          {options.map((option, index) => (
            <div
              key={option.value}
              role="option"
              aria-selected={option.value === value}
              data-active={index === active}
              className="v-select-option"
              onPointerEnter={() => setActive(index)}
              onClick={() => pick(option.value)}
            >
              <span className="v-select-value">{option.label ?? option.value}</span>
              {option.value === value && <Check size={14} strokeWidth={2} aria-hidden />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
