import { CalendarDays, Database, Fish, MapPin } from "lucide-react";
import type { FilterEcho, ScopeInfo } from "@/lib/schemas";
import { formatNumber } from "@/lib/utils";

export function ScopeBar({
  scope,
  filters,
  note,
}: {
  scope: ScopeInfo;
  filters: FilterEcho;
  note?: string | null;
}) {
  const items = [
    {
      icon: CalendarDays,
      label: filters.tahun_label,
    },
    {
      icon: Database,
      label: `${formatNumber(scope.row_count)} baris data`,
    },
    {
      icon: MapPin,
      label: `${formatNumber(scope.province_count)} provinsi · ${formatNumber(scope.regency_count)} kab/kota`,
    },
    {
      icon: Fish,
      label: `${formatNumber(scope.commodity_count)} komoditas · ${formatNumber(scope.group_count)} kelompok`,
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <span
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500 shadow-sm"
            >
              <Icon className="h-3 w-3 text-slate-400" />
              {item.label}
            </span>
          );
        })}
      </div>
      {note ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          <span className="font-semibold">Catatan cakupan: </span>
          {note}
        </div>
      ) : null}
    </div>
  );
}
