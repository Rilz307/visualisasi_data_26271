import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ErrorState({
  error,
  onRetry,
  compact = false,
}: {
  error: Error | string | null;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const message =
    typeof error === "string"
      ? error
      : error?.message ?? "Terjadi kesalahan saat memuat data.";
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-lg border border-rose-200 bg-rose-50/60 text-center ${
        compact ? "min-h-40 p-4" : "min-h-64 p-8"
      }`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-rose-500 shadow-sm">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-rose-800">Gagal memuat data</h3>
      <p className="mt-1 max-w-lg text-xs leading-relaxed text-rose-700">{message}</p>
      {onRetry ? (
        <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Coba lagi
        </Button>
      ) : null}
    </div>
  );
}
