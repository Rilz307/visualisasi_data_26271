"use client";

import { useEffect, useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  hint?: string;
};

export function MultiSelect({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled = false,
  searchable = true,
  emptyText = "Tidak ada opsi",
  className,
}: {
  label?: string;
  placeholder: string;
  options: SelectOption[];
  value: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  searchable?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const selectedSet = useMemo(() => new Set(value), [value]);
  const selectedLabels = useMemo(
    () =>
      value.map(
        (selected) =>
          options.find((option) => option.value === selected)?.label ?? selected,
      ),
    [options, value],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(needle) ||
        option.value.toLowerCase().includes(needle),
    );
  }, [options, search]);

  const visible = filtered.slice(0, 120);

  const toggle = (optionValue: string) => {
    if (selectedSet.has(optionValue)) {
      onChange(value.filter((item) => item !== optionValue));
    } else {
      onChange([...value, optionValue]);
    }
  };

  const triggerLabel =
    value.length === 0
      ? placeholder
      : value.length === 1
        ? selectedLabels[0]
        : `${selectedLabels[0]} +${value.length - 1}`;

  return (
    <div className={cn("min-w-0", className)}>
      {label ? (
        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </label>
      ) : null}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-xs shadow-sm transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
              value.length > 0 ? "text-slate-800" : "text-slate-400",
            )}
          >
            <span className="truncate">{triggerLabel}</span>
            <span className="flex shrink-0 items-center gap-1">
              {value.length > 0 ? (
                <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
                  {value.length}
                </span>
              ) : null}
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            sideOffset={6}
            align="start"
            className="z-[80] w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 outline-none data-[state=open]:animate-in"
          >
            {searchable ? (
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari..."
                  className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-2 text-xs text-slate-800 outline-none focus:border-teal-400 focus:bg-white"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Bersihkan pencarian"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="max-h-64 overflow-y-auto pr-0.5">
              {filtered.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-400">{emptyText}</p>
              ) : (
                visible.map((option) => {
                  const checked = selectedSet.has(option.value);
                  return (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          checked
                            ? "border-teal-600 bg-teal-600 text-white"
                            : "border-slate-300 bg-white",
                        )}
                      >
                        {checked ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => toggle(option.value)}
                      />
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {option.hint ? (
                        <span className="shrink-0 text-[10px] text-slate-400">{option.hint}</span>
                      ) : null}
                    </label>
                  );
                })
              )}
            </div>

            {filtered.length > visible.length ? (
              <p className="px-2 py-1.5 text-[10px] text-slate-400">
                Menampilkan {visible.length} dari {filtered.length}. Gunakan pencarian untuk
                mempersempit.
              </p>
            ) : null}

            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => onChange(filtered.map((option) => option.value))}
                className="rounded px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50"
              >
                Pilih semua
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="rounded px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100"
              >
                Bersihkan
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
