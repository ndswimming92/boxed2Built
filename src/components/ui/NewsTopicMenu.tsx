import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, ListFilter } from 'lucide-react';

export interface NewsTopicOption<T extends string> {
  value: T;
  label: string;
  /** One line under the label, so a visitor knows what they will get before choosing. */
  description: string;
}

interface NewsTopicMenuProps<T extends string> {
  options: Array<NewsTopicOption<T>>;
  value: T;
  onChange: (next: T) => void;
}

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

/**
 * Picks what the page shows: sales, all news, or one news topic. It replaces a
 * row of tabs that ran off the edge of a phone screen and hid the last choice
 * until the visitor happened to swipe. Here every choice is one tap away, each
 * with a line saying what it holds.
 */
function NewsTopicMenu<T extends string>({ options, value, onChange }: NewsTopicMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const current = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (next: T) => {
    setOpen(false);
    trigger.current?.focus();
    if (next !== value) onChange(next);
  };

  return (
    <div ref={wrapper} className="relative mb-4">
      <p className="mb-1.5 text-sm font-semibold uppercase tracking-wide text-gray-600">Show</p>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Show: ${current.label}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={`flex h-12 w-full items-center gap-3 rounded-lg border-2 border-brand-navy bg-white px-4 text-left text-base font-bold text-brand-navy shadow-sm transition-colors hover:bg-blue-50 sm:w-80 ${focusRing}`}
      >
        <ListFilter className="h-5 w-5 flex-none text-brand-gold" aria-hidden="true" />
        <span className="flex-1 truncate">{current.label}</span>
        <ChevronDown
          className={`h-5 w-5 flex-none transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="group"
          aria-label="Show"
          className="absolute left-0 top-full z-30 mt-2 w-full rounded-xl border border-blue-100 border-t-4 border-t-brand-gold bg-white p-2 shadow-xl sm:w-96"
        >
          {options.map((option) => {
            const isActive = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => choose(option.value)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${focusRing} ${
                  isActive ? 'bg-brand-navy text-white' : 'text-gray-900 hover:bg-blue-50'
                }`}
              >
                <span className="flex-1">
                  <span className="block text-base font-semibold">{option.label}</span>
                  <span className={`block text-sm ${isActive ? 'text-blue-100' : 'text-gray-600'}`}>
                    {option.description}
                  </span>
                </span>
                <Check className={`h-5 w-5 flex-none text-brand-gold ${isActive ? '' : 'invisible'}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default NewsTopicMenu;
