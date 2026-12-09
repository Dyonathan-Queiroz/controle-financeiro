import { useMutation, useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { CalendarPlus, Pencil, Plus, Repeat, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageLoader, Select } from "@/components/ui";
import { api, invalidateFinance, queryClient } from "@/lib/api";
import { brl, currentMonth, moneyInput, monthLabel, parseMoney, shiftMonth } from "@/lib/format";
import { useLookups } from "@/lib/queries";
import type { CategoryKind, RecurringItem } from "@/lib/types";

const useRecurring = () =>
  useQuery({ queryKey: ["recurring"], queryFn: () => api<RecurringItem[]>("/recurring") });

/** Data do vencimento no mês; dia 31 vira o último dia em meses mais curtos. */
function dateFor(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${month}-${String(Math.min(Math.max(day, 1), last)).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- Formulário da despesa fixa

function RecurringForm({ item, onClose }: { item?: RecurringItem; onClose: () => void }) {
  const { accounts, categories } = useLookups();
  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived || a.id === item?.account_id);
  const [type, setType] = useState<CategoryKind>(item?.type ?? "despesa");
  const [description, setDescription] = useState(item?.description ?? "");
  const [amount, setAmount] = useState(item ? moneyInput(item.amount) : "");
  const [day, setDay] = useState(String(item?.day ?? 10));
  const [accountId, setAccountId] = useState(String(item?.account_id ?? activeAccounts[0]?.id ?? ""));
  const [categoryId, setCategoryId] = useState(item?.category_id ? String(item.category_id) : "");
  const [active, setActive] = useState(item?.active ?? true);
  const [error, setError] = useState<string>();

  const save = useMutation({
    mutationFn: (body: object) =>
      item ? api(`/recurring/${item.id}`, { method: "PUT", body }) : api("/recurring", { method: "POST", body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
      toast.success(item ? "Item fixo atualizado" : "Item fixo cadastrado");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseMoney(amount);
    const d = Number(day);
    if (!description.trim()) return setError("Informe a descrição");
    if (!(value > 0)) return setError("Informe um valor válido, ex.: 1.200,00");
    if (!(d >= 1 && d <= 31)) return setError("O dia deve ser entre 1 e 31");
    if (!accountId) return setError("Escolha uma conta");
    setError(undefined);
    save.mutate({
      type,
      description: description.trim(),
      amount: value,
      day: d,
      account_id: Number(accountId),
      category_id: categoryId ? Number(categoryId) : null,
      active,
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "Editar item fixo" : "Novo item fixo"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="recurring-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="recurring-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["despesa", "receita"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setType(k);
                setCategoryId("");
              }}
              className={clsx(
                "rounded-lg py-2 text-sm font-medium transition",
                type === k
                  ? k === "despesa"
                    ? "bg-rose-600 text-white"
                    : "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-400",
              )}
            >
              {k === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>
        <Field label="Descrição">
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={type === "despesa" ? "Ex.: Aluguel" : "Ex.: Salário"}
            maxLength={200}
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor">
            <Input inputMode="decimal" placeholder="0,00" className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Dia do vencimento" hint="Dia 31 vira o último dia do mês">
            <Input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sem categoria</option>
              {(categories.data ?? [])
                .filter((c) => c.kind === type)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Conta">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Selecione…</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {item && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            Ativo (desmarque para pausar sem apagar)
          </label>
        )}
        {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Lançamento em lote

type Row = {
  key: string;
  month: string;
  recurringId: number | null;
  type: CategoryKind;
  description: string;
  amount: string;
  day: number;
  accountId: number | null;
  categoryId: number | null;
  already: boolean;
};

type Override = { checked?: boolean; amount?: string };

function LaunchSection({ items }: { items: RecurringItem[] }) {
  const { accounts, categories, categoryById } = useLookups();
  const activeAccounts = (accounts.data ?? []).filter((a) => !a.archived);
  const [startMonth, setStartMonth] = useState(shiftMonth(currentMonth(), 1));
  const [count, setCount] = useState(1);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [extras, setExtras] = useState<Row[]>([]);

  const months = useMemo(() => Array.from({ length: count }, (_, i) => shiftMonth(startMonth, i)), [startMonth, count]);
  const launched = useQuery({
    queryKey: ["recurring-launched", months.join(",")],
    queryFn: () => api<Record<string, number[]>>(`/recurring/launched?months=${months.join(",")}`),
  });

  const rows: Row[] = months.flatMap((month) => [
    ...items
      .filter((i) => i.active)
      .map((i) => ({
        key: `${i.id}-${month}`,
        month,
        recurringId: i.id,
        type: i.type,
        description: i.description,
        amount: moneyInput(i.amount),
        day: i.day,
        accountId: i.account_id,
        categoryId: i.category_id,
        already: (launched.data?.[month] ?? []).includes(i.id),
      })),
    ...extras.filter((e) => e.month === month),
  ]);

  const isChecked = (r: Row) => !r.already && (overrides[r.key]?.checked ?? true);
  const amountOf = (r: Row) => (r.recurringId ? (overrides[r.key]?.amount ?? r.amount) : r.amount);
  const selected = rows.filter(isChecked);
  const sum = (t: CategoryKind) =>
    selected.filter((r) => r.type === t).reduce((s, r) => s + (parseMoney(amountOf(r)) || 0), 0);

  const setOverride = (key: string, patch: Override) =>
    setOverrides((o) => ({ ...o, [key]: { ...o[key], ...patch } }));
  const setExtra = (key: string, patch: Partial<Row>) =>
    setExtras((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const addExtra = (month: string) =>
    setExtras((xs) => [
      ...xs,
      {
        key: `extra-${Date.now()}-${xs.length}`,
        month,
        recurringId: null,
        type: "despesa",
        description: "",
        amount: "",
        day: 10,
        accountId: activeAccounts[0]?.id ?? null,
        categoryId: null,
        already: false,
      },
    ]);

  const launch = useMutation({
    mutationFn: (body: object) => api<unknown[]>("/transactions/batch", { method: "POST", body }),
    onSuccess: (created) => {
      invalidateFinance();
      queryClient.invalidateQueries({ queryKey: ["recurring-launched"] });
      setOverrides({});
      setExtras([]);
      toast.success(`${created.length} lançamento(s) criado(s) como pendentes`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit() {
    for (const r of selected) {
      const label = `${r.description || "Item avulso"} (${monthLabel(r.month)})`;
      if (!r.description.trim()) return toast.error(`Preencha a descrição do item avulso em ${monthLabel(r.month)}`);
      if (!(parseMoney(amountOf(r)) > 0)) return toast.error(`Valor inválido em ${label}`);
      if (!r.accountId) return toast.error(`Escolha a conta de ${label}`);
    }
    launch.mutate({
      items: selected.map((r) => ({
        type: r.type,
        description: r.description.trim(),
        amount: parseMoney(amountOf(r)),
        date: dateFor(r.month, r.day),
        paid: false,
        account_id: r.accountId,
        destination_account_id: null,
        category_id: r.categoryId,
        notes: null,
        recurring_id: r.recurringId,
      })),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Lançar nos próximos meses</h2>
          <p className="text-sm text-slate-500">
            Confira os valores, desmarque o que não se aplica e adicione itens avulsos. Tudo entra como pendente.
          </p>
        </div>
        <div className="flex gap-2">
          <Field label="A partir de" className="w-40">
            <Input type="month" value={startMonth} onChange={(e) => e.target.value && setStartMonth(e.target.value)} />
          </Field>
          <Field label="Meses" className="w-28">
            <Select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "mês" : "meses"}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      {launched.isLoading ? (
        <PageLoader />
      ) : (
        months.map((month) => {
          const monthRows = rows.filter((r) => r.month === month);
          const monthTotal = monthRows
            .filter(isChecked)
            .reduce((s, r) => s + (r.type === "despesa" ? -1 : 1) * (parseMoney(amountOf(r)) || 0), 0);
          return (
            <Card key={month} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <h3 className="font-semibold">{monthLabel(month)}</h3>
                <span className={clsx("tabular text-sm font-medium", monthTotal < 0 ? "text-rose-600" : "text-emerald-600")}>
                  Saldo do lote: {brl(monthTotal)}
                </span>
              </div>
              {monthRows.length === 0 && (
                <p className="px-4 py-4 text-sm text-slate-500">Nenhum item fixo ativo. Adicione um item avulso abaixo.</p>
              )}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {monthRows.map((r) =>
                  r.recurringId ? (
                    <label
                      key={r.key}
                      className={clsx("flex items-center gap-3 px-4 py-2.5", r.already ? "opacity-60" : "cursor-pointer")}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-indigo-600"
                        checked={isChecked(r)}
                        disabled={r.already}
                        onChange={(e) => setOverride(r.key, { checked: e.target.checked })}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: r.categoryId ? categoryById.get(r.categoryId)?.color : "#94a3b8" }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{r.description}</p>
                        <p className="text-xs text-slate-500">
                          Dia {dateFor(r.month, r.day).slice(8)} ·{" "}
                          {r.categoryId ? categoryById.get(r.categoryId)?.name : "Sem categoria"}
                        </p>
                      </div>
                      {r.already ? (
                        <Badge tone="emerald">Já lançado</Badge>
                      ) : (
                        <div className="relative w-32 shrink-0">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                            {r.type === "despesa" ? "−R$" : "+R$"}
                          </span>
                          <Input
                            inputMode="decimal"
                            className={clsx("tabular h-9 pl-10 text-right", r.type === "receita" && "text-emerald-600")}
                            value={amountOf(r)}
                            onChange={(e) => setOverride(r.key, { amount: e.target.value })}
                          />
                        </div>
                      )}
                    </label>
                  ) : (
                    <div key={r.key} className="space-y-2 bg-indigo-50/40 px-4 py-3 dark:bg-indigo-500/5">
                      <div className="flex gap-2">
                        <Input
                          className="h-9 flex-1"
                          placeholder="Descrição do item avulso"
                          value={r.description}
                          maxLength={200}
                          onChange={(e) => setExtra(r.key, { description: e.target.value })}
                        />
                        <Input
                          inputMode="decimal"
                          placeholder="0,00"
                          className="tabular h-9 w-32 text-right"
                          value={r.amount}
                          onChange={(e) => setExtra(r.key, { amount: e.target.value })}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remover item avulso"
                          onClick={() => setExtras((xs) => xs.filter((x) => x.key !== r.key))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1.4fr_1.4fr_5rem]">
                      <Select
                        className="h-9"
                        aria-label="Tipo"
                        value={r.type}
                        onChange={(e) => setExtra(r.key, { type: e.target.value as CategoryKind, categoryId: null })}
                      >
                        <option value="despesa">Despesa</option>
                        <option value="receita">Receita</option>
                      </Select>
                      <Select
                        className="h-9"
                        value={r.categoryId ?? ""}
                        onChange={(e) => setExtra(r.key, { categoryId: e.target.value ? Number(e.target.value) : null })}
                      >
                        <option value="">Sem categoria</option>
                        {(categories.data ?? [])
                          .filter((c) => c.kind === r.type)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </Select>
                      <Select
                        className="h-9"
                        value={r.accountId ?? ""}
                        onChange={(e) => setExtra(r.key, { accountId: e.target.value ? Number(e.target.value) : null })}
                      >
                        {activeAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                          Dia
                        </span>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          aria-label="Dia"
                          className="h-9 pl-9"
                          value={r.day}
                          onChange={(e) => setExtra(r.key, { day: Number(e.target.value) || 1 })}
                        />
                      </div>
                      </div>
                    </div>
                  ),
                )}
              </div>
              <div className="border-t border-slate-100 px-4 py-2 dark:border-slate-800">
                <Button variant="ghost" size="sm" onClick={() => addExtra(month)}>
                  <Plus className="h-4 w-4" /> Item avulso
                </Button>
              </div>
            </Card>
          );
        })
      )}

      <Card className="z-20 flex flex-col gap-3 p-4 shadow-lg sm:flex-row sm:items-center sm:justify-between lg:sticky lg:bottom-4">
        <div className="text-sm">
          <span className="font-medium">{selected.length} item(ns) selecionado(s)</span>
          <span className="text-slate-500">
            {" "}
            · despesas <span className="tabular text-rose-600">{brl(sum("despesa"))}</span> · receitas{" "}
            <span className="tabular text-emerald-600">{brl(sum("receita"))}</span>
          </span>
        </div>
        <Button onClick={submit} loading={launch.isPending} disabled={selected.length === 0}>
          <CalendarPlus className="h-4 w-4" /> Lançar {selected.length || ""}
        </Button>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Página

export function Planning() {
  const { data, isLoading } = useRecurring();
  const { accountById, categoryById } = useLookups();
  const [form, setForm] = useState<{ item?: RecurringItem } | null>(null);
  const [toDelete, setToDelete] = useState<RecurringItem | null>(null);

  const del = useMutation({
    mutationFn: (id: number) => api(`/recurring/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
      toast.success("Item fixo excluído");
      setToDelete(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const items = data ?? [];
  const active = items.filter((i) => i.active);
  const fixedExpense = active.filter((i) => i.type === "despesa").reduce((s, i) => s + i.amount, 0);
  const fixedIncome = active.filter((i) => i.type === "receita").reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Planejamento</h1>
        <p className="text-sm text-slate-500">Cadastre o que se repete todo mês e lance os próximos meses de uma vez</p>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Despesas e receitas fixas</h2>
            <p className="text-xs text-slate-500">
              Por mês: despesas <span className="tabular text-rose-600">{brl(fixedExpense)}</span> · receitas{" "}
              <span className="tabular text-emerald-600">{brl(fixedIncome)}</span>
            </p>
          </div>
          <Button size="sm" onClick={() => setForm({})}>
            <Plus className="h-4 w-4" /> Novo item fixo
          </Button>
        </div>
        {isLoading ? (
          <PageLoader />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Repeat className="h-6 w-6" />}
            title="Nenhum item fixo"
            description="Cadastre aluguel, internet, escola, salário… e depois lance os próximos meses com um clique."
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((i) => {
              const cat = i.category_id ? categoryById.get(i.category_id) : undefined;
              return (
                <li key={i.id} className={clsx("group flex items-center gap-3 px-5 py-3", !i.active && "opacity-50")}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cat?.color ?? "#94a3b8" }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {i.description} {!i.active && <Badge>Pausado</Badge>}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      Todo dia {i.day} · {cat?.name ?? "Sem categoria"} · {accountById.get(i.account_id)?.name ?? "?"}
                    </p>
                  </div>
                  <span className={clsx("tabular text-sm font-semibold", i.type === "receita" && "text-emerald-600 dark:text-emerald-400")}>
                    {i.type === "despesa" ? "−" : "+"}
                    {brl(i.amount)}
                  </span>
                  <div className="flex gap-1 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => setForm({ item: i })}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Excluir" onClick={() => setToDelete(i)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {!isLoading && <LaunchSection items={items} />}

      {form && <RecurringForm item={form.item} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        title="Excluir item fixo"
        message={`Excluir "${toDelete?.description}"? Os lançamentos já feitos a partir dele continuam em Lançamentos.`}
        loading={del.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}
