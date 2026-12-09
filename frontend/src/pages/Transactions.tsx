import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Plus, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { MonthPicker } from "@/components/MonthPicker";
import { TransactionRow } from "@/components/TransactionRow";
import { Button, Card, ConfirmDialog, EmptyState, Input, PageLoader, Select } from "@/components/ui";
import { api, invalidateFinance } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import { brl, formatDayHeader } from "@/lib/format";
import { useLookups } from "@/lib/queries";
import type { Transaction } from "@/lib/types";

export function Transactions() {
  const { month, openNewTransaction } = useApp();
  const { accounts, categories, accountById, categoryById } = useLookups();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const search = useDeferredValue(q);

  const params = new URLSearchParams({ month });
  if (type) params.set("type", type);
  if (accountId) params.set("account_id", accountId);
  if (categoryId) params.set("category_id", categoryId);
  if (status) params.set("paid", status);
  if (search.trim()) params.set("q", search.trim());

  const { data, isLoading } = useQuery({
    queryKey: ["transactions", params.toString()],
    queryFn: () => api<Transaction[]>(`/transactions?${params}`),
    placeholderData: (prev) => prev,
  });

  const del = useMutation({
    mutationFn: ({ tx, all }: { tx: Transaction; all: boolean }) =>
      api<void>(`/transactions/${tx.id}${all ? "?all_installments=true" : ""}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateFinance();
      toast.success("Lançamento excluído");
      setToDelete(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const { groups, income, expense } = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    let income = 0;
    let expense = 0;
    for (const tx of data ?? []) {
      if (!groups.has(tx.date)) groups.set(tx.date, []);
      groups.get(tx.date)!.push(tx);
      if (tx.type === "receita") income += tx.amount;
      if (tx.type === "despesa") expense += tx.amount;
    }
    return { groups: [...groups.entries()], income, expense };
  }, [data]);

  const hasFilters = !!(q || type || accountId || categoryId || status);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lançamentos</h1>
          <p className="text-sm text-slate-500">Receitas, despesas e transferências</p>
        </div>
        <div className="flex items-center gap-2">
          <MonthPicker />
          <Button className="hidden sm:inline-flex" onClick={() => openNewTransaction()}>
            <Plus className="h-4 w-4" /> Novo
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ["Receitas", income, "text-emerald-600 dark:text-emerald-400"],
          ["Despesas", expense, "text-rose-600 dark:text-rose-400"],
          ["Saldo", income - expense, income - expense >= 0 ? "" : "text-rose-600"],
        ].map(([label, value, cls]) => (
          <Card key={label as string} className="px-4 py-3">
            <p className="text-xs text-slate-500">{label as string}</p>
            <p className={`tabular mt-0.5 truncate text-sm font-semibold sm:text-lg ${cls}`}>{brl(value as number)}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="grid gap-2 border-b border-slate-100 p-3 dark:border-slate-800 sm:grid-cols-2 xl:grid-cols-5">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Buscar…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Todos os tipos</option>
            <option value="receita">Receitas</option>
            <option value="despesa">Despesas</option>
            <option value="transferencia">Transferências</option>
          </Select>
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Todas as contas</option>
            {accounts.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Qualquer situação</option>
            <option value="true">Efetivados</option>
            <option value="false">Pendentes</option>
          </Select>
        </div>

        {isLoading ? (
          <PageLoader />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight className="h-6 w-6" />}
            title={hasFilters ? "Nenhum lançamento encontrado" : "Nenhum lançamento neste mês"}
            description={hasFilters ? "Tente ajustar os filtros." : "Registre sua primeira receita ou despesa."}
            action={
              !hasFilters && (
                <Button onClick={() => openNewTransaction()}>
                  <Plus className="h-4 w-4" /> Novo lançamento
                </Button>
              )
            }
          />
        ) : (
          groups.map(([date, txs]) => (
            <div key={date}>
              <div className="bg-slate-50/80 px-4 py-1.5 text-xs font-medium text-slate-500 dark:bg-slate-800/40">
                {formatDayHeader(date)}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {txs.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    accountById={accountById}
                    categoryById={categoryById}
                    onDelete={setToDelete}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </Card>

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir lançamento"
        message={
          toDelete?.installment_group
            ? `"${toDelete.description}" faz parte de um parcelamento. Excluir só esta parcela ou todas?`
            : `Tem certeza que deseja excluir "${toDelete?.description}"? Esta ação não pode ser desfeita.`
        }
        confirmLabel={toDelete?.installment_group ? "Só esta" : "Excluir"}
        loading={del.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate({ tx: toDelete, all: false })}
        extra={
          toDelete?.installment_group ? (
            <Button variant="danger" onClick={() => del.mutate({ tx: toDelete, all: true })} loading={del.isPending}>
              Todas
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
