"use client";

import { FC } from "react";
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
          "h-10 w-full rounded-xl border border-neutral-700/90 bg-neutral-900/95 px-3.5 py-2 text-sm font-medium text-neutral-100 shadow-sm ring-offset-neutral-950 transition-all duration-150 hover:border-neutral-500 hover:bg-neutral-800/90 focus:border-web-title focus:outline-none focus:ring-2 focus:ring-web-title/25 focus:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:truncate [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-neutral-400 [&>svg]:opacity-100 [&>svg]:transition-transform [&>svg]:duration-200 [&[data-state=open]]:border-web-title [&[data-state=open]]:ring-2 [&[data-state=open]]:ring-web-title/25 [&[data-state=open]>svg]:rotate-180 [&[data-state=open]>svg]:text-web-title",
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
          "z-[120] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-neutral-700/90 bg-neutral-900/95 text-neutral-100 shadow-2xl shadow-black/60 backdrop-blur-md",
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
                className={twMerge(
                  "cursor-pointer rounded-lg py-2 pl-8 pr-3 text-sm text-neutral-200 transition-colors focus:bg-neutral-800 focus:text-white data-[state=checked]:bg-web-title/15 data-[state=checked]:font-semibold data-[state=checked]:text-web-title",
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
