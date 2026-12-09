import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/lib/app-context";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";

export function MonthPicker() {
  const { month, setMonth } = useApp();
  const isCurrent = month === currentMonth();
  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <button
          onClick={() => setMonth(shiftMonth(month, -1))}
          className="flex h-9 w-9 items-center justify-center rounded-l-lg text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[9.5rem] text-center text-sm font-medium">{monthLabel(month)}</span>
        <button
          onClick={() => setMonth(shiftMonth(month, 1))}
          className="flex h-9 w-9 items-center justify-center rounded-r-lg text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      {!isCurrent && (
        <button
          onClick={() => setMonth(currentMonth())}
          className="rounded-lg px-2.5 py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
        >
          Hoje
        </button>
      )}
    </div>
  );
}
