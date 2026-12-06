import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SimpleColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  className?: string;
  render?: (row: T, index: number) => ReactNode;
};

export function SimpleTable<T>({
  columns,
  rows,
  emptyText = "Tidak ada baris data.",
  dense = false,
  onRowClick,
  rowKey,
  maxHeight,
}: {
  columns: SimpleColumn<T>[];
  rows: T[];
  emptyText?: string;
  dense?: boolean;
  onRowClick?: (row: T) => void;
  rowKey?: (row: T, index: number) => string;
  maxHeight?: number;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-400">
        {emptyText}
      </p>
    );
  }

  return (
    <div
      className={cn("overflow-auto rounded-lg border border-slate-100", maxHeight && "overflow-y-auto")}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(
                  "whitespace-nowrap border-b border-slate-200 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500",
                  column.align === "right" && "text-right",
                  column.align === "center" && "text-center",
                  column.className,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={rowKey ? rowKey(row, index) : index}
              className={cn(
                "border-b border-slate-50 last:border-0",
                onRowClick && "cursor-pointer transition-colors hover:bg-teal-50/40",
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    "px-3 text-[11px] text-slate-600",
                    dense ? "py-1.5" : "py-2",
                    column.align === "right" && "text-right tabular-nums",
                    column.align === "center" && "text-center",
                    column.className,
                  )}
                >
                  {column.render
                    ? column.render(row, index)
                    : String((row as Record<string, unknown>)[column.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
