import { Database, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({
  title = "Tidak ada data pada filter ini",
  description = "Kombinasi filter tidak menghasilkan baris data. Longgarkan filter wilayah, komoditas, atau tahun.",
  onReset,
  className,
  compact = false,
}: {
  title?: string;
  description?: string;
  onReset?: () => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-center",
        compact ? "min-h-40 p-4" : "min-h-64 p-8",
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm">
        <Database className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-700">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
      {onReset ? (
        <Button size="sm" variant="outline" className="mt-3" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset filter
        </Button>
      ) : null}
    </div>
  );
}
