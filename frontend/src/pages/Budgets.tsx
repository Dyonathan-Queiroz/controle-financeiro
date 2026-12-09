import { useMutation, useQuery } from "@tanstack/react-query";
import { Copy, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MonthPicker } from "@/components/MonthPicker";
import { Button, Card, EmptyState, Input, PageLoader, ProgressBar } from "@/components/ui";
import { api, invalidateFinance, queryClient } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import { brl, moneyInput, parseMoney, shiftMonth } from "@/lib/format";
import type { BudgetRow } from "@/lib/types";

function BudgetInput({ row, month }: { row: BudgetRow; month: string }) {
  const [value, setValue] = useState(row.budget ? moneyInput(row.budget) : "");
  useEffect(() => setValue(row.budget ? moneyInput(row.budget) : ""), [row.budget, month]);

  const save = useMutation({
    mutationFn: (amount: number) =>
      api("/budgets", { method: "PUT", body: { category_id: row.category_id, month, amount } }),
    onSuccess: () => invalidateFinance(),
    onError: (e: Error) => toast.error(e.message),
  });

  function commit() {
    const amount = value.trim() ? parseMoney(value) : 0;
    if (Number.isNaN(amount) || amount < 0) {
      toast.error("Valor inválido");
      setValue(row.budget ? moneyInput(row.budget) : "");
      return;
    }
    if (amount !== row.budget) save.mutate(amount);
  }

  return (
    <div className="relative w-32 shrink-0">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">R$</span>
      <Input
        inputMode="decimal"
        placeholder="0,00"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="tabular h-9 pl-8 text-right"
      />
    </div>
  );
}

export function Budgets() {
  const { month } = useApp();
  const { data, isLoading } = useQuery({
    queryKey: ["budgets", month],
    queryFn: () => api<BudgetRow[]>(`/budgets?month=${month}`),
    placeholderData: (prev) => prev,
  });

  const copy = useMutation({
    mutationFn: () =>
      api("/budgets/copy", { method: "POST", body: { from_month: shiftMonth(month, -1), to_month: month } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      invalidateFinance();
      toast.success("Orçamento copiado do mês anterior");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = data ?? [];
  const totalBudget = rows.reduce((s, r) => s + r.budget, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
  const sorted = [...rows].sort((a, b) => (b.budget > 0 ? 1 : 0) - (a.budget > 0 ? 1 : 0) || b.spent - a.spent);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orçamentos</h1>
          <p className="text-sm text-slate-500">Previsto x realizado por categoria de despesa</p>
        </div>
        <div className="flex items-center gap-2">
          <MonthPicker />
          <Button variant="secondary" onClick={() => copy.mutate()} loading={copy.isPending} title="Copiar do mês anterior">
            <Copy className="h-4 w-4" />
            <span className="hidden sm:inline">Copiar anterior</span>
          </Button>
        </div>
      </div>

      {isLoading ? (
        <PageLoader />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Target className="h-6 w-6" />} title="Nenhuma categoria de despesa" description="Crie categorias de despesa para definir orçamentos." />
        </Card>
      ) : (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm text-slate-500">Gasto no mês</p>
                <p className="tabular text-2xl font-semibold">
                  {brl(totalSpent)} <span className="text-base font-normal text-slate-400">de {brl(totalBudget)}</span>
                </p>
              </div>
              {totalBudget > 0 && (
                <p className={totalBudget - totalSpent >= 0 ? "text-sm text-emerald-600" : "text-sm text-rose-600"}>
                  {totalBudget - totalSpent >= 0
                    ? `${brl(totalBudget - totalSpent)} disponível`
                    : `${brl(totalSpent - totalBudget)} acima do orçado`}
                </p>
              )}
            </div>
            <ProgressBar className="mt-4 h-3" value={totalSpent} max={totalBudget} />
          </Card>

          <Card className="divide-y divide-slate-100 dark:divide-slate-800">
            {sorted.map((r) => {
              const pct = r.budget > 0 ? (r.spent / r.budget) * 100 : null;
              return (
                <div key={r.category_id} className="flex items-center gap-4 px-5 py-4">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-medium">{r.name}</p>
                      <p className="tabular shrink-0 text-xs text-slate-500">
                        {brl(r.spent)}
                        {pct !== null && <span className="ml-1.5">({pct.toFixed(0)}%)</span>}
                      </p>
                    </div>
                    {r.budget > 0 ? (
                      <ProgressBar className="mt-2" value={r.spent} max={r.budget} />
                    ) : (
                      <p className="mt-1 text-xs text-slate-400">Sem orçamento definido</p>
                    )}
                  </div>
                  <BudgetInput row={r} month={month} />
                </div>
              );
            })}
          </Card>
          <p className="text-center text-xs text-slate-400">
            Digite o valor e pressione Enter ou saia do campo para salvar. Deixe vazio para remover.
          </p>
        </>
      )}
    </div>
  );
}
