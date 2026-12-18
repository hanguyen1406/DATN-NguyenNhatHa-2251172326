"use client";

import { FC, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../shadcn/select";
import { twMerge } from "tailwind-merge";

const EMPTY_SENTINEL = "__EMPTY_SELECT_VALUE__";

export interface SelectOption {
  value: string;
  label: string;
}

export interface NettromSelectProps {
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  value?: string;
  className?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
  classNames?: {
    select?: string;
    trigger?: string;
    value?: string;
    content?: string;
    group?: string;
    label?: string;
    item?: string;
  };
  items: readonly SelectOption[];
  onValueChange?: (value: string) => void;
}

export const Select: FC<NettromSelectProps> = ({
  id,
  disabled,
  placeholder,
  value,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
  classNames,
  items,
  onValueChange,
}) => {
  const normalizedValue =
    value === undefined ? undefined : value === "" ? EMPTY_SENTINEL : value;

  return (
    <ShadcnSelect
      value={normalizedValue}
      disabled={disabled}
      onValueChange={(nextValue) =>
        onValueChange?.(nextValue === EMPTY_SENTINEL ? "" : nextValue)
      }
    >
      <SelectTrigger
        id={id}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        className={twMerge(
          "h-10 w-full min-w-0 rounded-xl border border-neutral-700/90 bg-neutral-900/95 px-3.5 py-2 text-sm font-medium text-neutral-100 shadow-sm ring-offset-neutral-950 transition-all duration-150 hover:border-neutral-500 hover:bg-neutral-800/90 focus:border-web-title focus:outline-none focus:ring-2 focus:ring-web-title/25 focus:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:ml-2 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-neutral-400 [&>svg]:opacity-100 [&>svg]:transition-transform [&>svg]:duration-200 [&[data-state=open]]:border-web-title [&[data-state=open]]:ring-2 [&[data-state=open]]:ring-web-title/25 [&[data-state=open]>svg]:rotate-180 [&[data-state=open]>svg]:text-web-title",
          className,
          classNames?.trigger,
        )}
      >
        <SelectValue
          placeholder={placeholder}
          className={twMerge("truncate", classNames?.value)}
        />
      </SelectTrigger>
      <SelectContent
        position="popper"
        sideOffset={6}
        className={twMerge(
          "z-[120] max-h-72 w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-neutral-700/90 bg-neutral-900/95 text-neutral-100 shadow-2xl shadow-black/60 backdrop-blur-md",
          classNames?.content,
        )}
      >
        <SelectGroup className={twMerge("p-1", classNames?.group)}>
          {items.map((item) => {
            const itemValue = item.value === "" ? EMPTY_SENTINEL : item.value;
            return (
              <SelectItem
                key={itemValue}
                value={itemValue}
                title={item.label}
                className={twMerge(
                  "cursor-pointer rounded-lg py-2 pl-8 pr-3 text-sm text-neutral-200 transition-colors focus:bg-neutral-800 focus:text-white data-[state=checked]:bg-web-title/15 data-[state=checked]:font-semibold data-[state=checked]:text-web-title [&>span:last-child]:block [&>span:last-child]:min-w-0 [&>span:last-child]:truncate",
                  classNames?.item,
                )}
              >
                {item.label}
              </SelectItem>
            );
          })}
        </SelectGroup>
      </SelectContent>
    </ShadcnSelect>
  );
};

function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLocaleLowerCase();
}

export interface SearchableSelectProps {
  id?: string;
  value: string;
  items: readonly SelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

export const SearchableSelect: FC<SearchableSelectProps> = ({
  id,
  value,
  items,
  onValueChange,
  placeholder = "Chọn...",
  searchPlaceholder = "Nhập để tìm kiếm...",
  emptyText = "Không tìm thấy kết quả",
  disabled = false,
  className,
  contentClassName,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedItem = useMemo(
    () => items.find((item) => item.value === value),
    [items, value],
  );

  const filteredItems = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    if (!q) return items;
    return items.filter((item) =>
      normalizeSearchText(item.label).includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) setQuery("");
            return !prev;
          });
        }}
        title={selectedItem?.label || placeholder}
        className={twMerge(
          "flex h-10 w-full min-w-0 items-center justify-between rounded-xl border border-neutral-700/90 bg-neutral-900/95 px-3 py-2 text-left text-sm font-medium text-neutral-100 shadow-sm transition-all duration-150 hover:border-neutral-500 hover:bg-neutral-800/90 focus:border-web-title focus:outline-none focus:ring-2 focus:ring-web-title/25 disabled:cursor-not-allowed disabled:opacity-50",
          open && "border-web-title ring-2 ring-web-title/25",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedItem ? selectedItem.label : placeholder}
        </span>
        <ChevronDown
          className={twMerge(
            "ml-2 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200",
            open && "rotate-180 text-web-title",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          className={twMerge(
            "absolute right-0 top-[calc(100%+6px)] z-[120] w-full min-w-[240px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-neutral-700/90 bg-neutral-900/95 text-neutral-100 shadow-2xl shadow-black/60 backdrop-blur-md",
            contentClassName,
          )}
        >
          <div className="border-b border-neutral-800 p-2">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-neutral-500"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 w-full rounded-lg border border-neutral-700 bg-neutral-950 pl-8 pr-7 text-xs text-white placeholder:text-neutral-500 focus:border-web-title focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-1.5 rounded p-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto p-1"
          >
            {filteredItems.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-neutral-500">
                {emptyText}
              </li>
            ) : (
              filteredItems.map((item) => {
                const selected = item.value === value;
                return (
                  <li key={item.value} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      title={item.label}
                      onClick={() => {
                        onValueChange(item.value);
                        setQuery("");
                        setOpen(false);
                      }}
                      className={twMerge(
                        "flex w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-neutral-800 hover:text-white",
                        selected
                          ? "bg-web-title/15 font-semibold text-web-title"
                          : "text-neutral-200",
                      )}
                    >
                      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                        {selected ? (
                          <Check className="h-3.5 w-3.5 text-web-title" aria-hidden="true" />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
};
