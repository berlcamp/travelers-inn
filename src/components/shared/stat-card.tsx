import type { LucideIcon } from "lucide-react";
import { card } from "@/components/brand/styles";
import { cn } from "@/lib/utils";

// The car-rental stat tile: a gradient icon square on top, the figure big
// beneath it, the label small under that. The figure is the point.
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "cta-gradient",
  className,
}: {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  hint?: string;
  /** Background of the icon square — a gradient class or a solid `bg-*`. */
  tone?: string;
  className?: string;
}) {
  return (
    <div className={cn(card, "flex flex-col gap-3 p-4", className)}>
      {Icon ? (
        <span
          className={cn(
            "grid size-10 place-items-center rounded-xl text-white shadow-md shadow-blue-900/15",
            tone
          )}
        >
          <Icon className="size-5" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="money block truncate text-2xl leading-tight font-bold text-slate-900">
          {value}
        </span>
        <span className="block text-xs font-medium text-slate-500">{label}</span>
        {hint ? <span className="mt-0.5 block truncate text-xs text-slate-400">{hint}</span> : null}
      </span>
    </div>
  );
}
