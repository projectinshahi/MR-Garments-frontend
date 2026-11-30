"use client";

import { Check, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** One choice: `value` is what `onChange` gets; `label` is its accessible name and the trigger's text once chosen. */
export type SearchOption = { value: string; label: string };

/**
 * A searchable picker: a select-looking button that opens a panel with a search box and the matching options (the
 * supplier form's currency, Record payment's supplier). Arrow keys move, Enter picks, Escape closes. It is drawn in the
 * page, never by the browser, so it opens the same way with a mouse, a keyboard and a finger on every browser. The
 * panel is at least 20rem wide (a narrow field would cut the names) but never wider or taller than the screen, so it
 * works on a phone. Orchestrator-owned.
 */
export function SearchCombobox<T extends SearchOption>({
  id,
  value,
  onChange,
  options,
  search,
  renderOption = (option) => <span className="min-w-0 flex-1 truncate">{option.label}</span>,
  unknownText,
  invalid = false,
  disabled = false,
  required = false,
  placeholder,
  searchLabel,
  searchPlaceholder,
  listLabel,
  noMatch,
  empty,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly T[];
  /** The options matching the query, best first; an empty query gives the order to open with. */
  search: (options: readonly T[], query: string) => T[];
  renderOption?: (option: T) => React.ReactNode;
  /** The trigger's text for a value the options lack (the list failed to load). */
  unknownText?: (value: string) => string;
  invalid?: boolean;
  disabled?: boolean;
  /** Announced as required (the label's RequiredMark is aria-hidden). */
  required?: boolean;
  placeholder: string;
  searchLabel: string;
  searchPlaceholder: string;
  listLabel: string;
  noMatch: (query: string) => string;
  /** Shown when there is nothing at all to choose. */
  empty: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const results = useMemo(() => search(options, query), [search, options, query]);
  const selected = options.find((option) => option.value === value);
  const activeId = results[active] ? `${listId}-${results[active].value}` : undefined;

  // Opening starts a fresh search with the current value in view; typing starts from the first match.
  const openChange = (next: boolean) => {
    if (next) {
      setQuery("");
      setActive(Math.max(0, search(options, "").findIndex((option) => option.value === value)));
    }
    setOpen(next);
  };
  useEffect(() => {
    listRef.current?.querySelector(`[id="${activeId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.length) return;
      setActive((index) => (event.key === "ArrowDown" ? (index + 1) % results.length : (index - 1 + results.length) % results.length));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : Math.max(0, results.length - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const chosen = results[active];
      if (chosen) pick(chosen.value);
    }
    // Escape closes through the popover itself.
  };

  return (
    <Popover open={open} onOpenChange={openChange} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          disabled={disabled}
          // Like a native select: the arrow keys open it too (Enter and Space already do).
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            openChange(true);
          }}
          className={cn(
            "relative flex h-[42px] w-full items-center rounded-lg border border-input bg-input-background pr-9 pl-3 text-left text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/25 disabled:opacity-50 aria-invalid:border-destructive",
            !value && "text-placeholder",
          )}
        >
          <span className="truncate">{selected ? selected.label : value && unknownText ? unknownText(value) : placeholder}</span>
          <span aria-hidden className="pointer-events-none absolute top-1/2 right-[13px] -translate-y-1/2 text-[10px] text-foreground">
            ▼
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[max(var(--radix-popover-trigger-width),20rem)] max-w-[calc(100vw-2rem)] p-0"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <div className="flex items-center gap-2 border-b px-3">
          <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            aria-label={searchLabel}
            aria-controls={listId}
            aria-activedescendant={activeId}
            autoComplete="off"
            spellCheck={false}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-placeholder"
          />
        </div>
        {results.length === 0 ? (
          <p role="status" className="px-3 py-3 text-sm text-muted-foreground">
            {options.length === 0 ? empty : noMatch(query.trim())}
          </p>
        ) : (
          <ul ref={listRef} id={listId} role="listbox" aria-label={listLabel} className="max-h-[min(16rem,50dvh)] overflow-y-auto p-1">
            {results.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <li
                  key={option.value}
                  id={`${listId}-${option.value}`}
                  role="option"
                  aria-label={option.label}
                  aria-selected={isSelected}
                  onMouseMove={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(option.value)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none",
                    index === active && "bg-info-soft text-primary",
                  )}
                >
                  {renderOption(option)}
                  <Check aria-hidden className={cn("size-4 shrink-0", isSelected ? "opacity-100" : "opacity-0")} />
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
