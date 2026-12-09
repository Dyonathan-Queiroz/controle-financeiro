import { useMutation } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, invalidateFinance } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import { moneyInput, parseMoney, todayISO } from "@/lib/format";
import { useLookups } from "@/lib/queries";
import type { Transaction, TransactionInput, TxType } from "@/lib/types";
import { Button, Field, Input, Modal, Select } from "./ui";

const TYPES: { value: TxType; label: string; active: string }[] = [
  { value: "despesa", label: "Despesa", active: "bg-rose-600 text-white" },
  { value: "receita", label: "Receita", active: "bg-emerald-600 text-white" },
  { value: "transferencia", label: "Transferência", active: "bg-indigo-600 text-white" },
];

type FormState = {
  type: TxType;
  description: string;
  amount: string;
  date: string;
  paid: boolean;
  account_id: string;
  destination_account_id: string;
  category_id: string;
  notes: string;
  installments: string;
};

function initialState(tx?: Transaction, defaultType?: TxType, firstAccount?: number): FormState {
  if (tx) {
    return {
      type: tx.type,
      description: tx.description,
      amount: moneyInput(tx.amount),
      date: tx.date,
      paid: tx.paid,
      account_id: String(tx.account_id),
      destination_account_id: tx.destination_account_id ? String(tx.destination_account_id) : "",
      category_id: tx.category_id ? String(tx.category_id) : "",
      notes: tx.notes ?? "",
      installments: "1",
    };
  }
  return {
    type: defaultType ?? "despesa",
    description: "",
    amount: "",
    date: todayISO(),
    paid: true,
    account_id: firstAccount ? String(firstAccount) : "",
    destination_account_id: "",
    category_id: "",
    notes: "",
    installments: "1",
  };
}

export function TransactionForm() {
  const { txEditor, closeTransaction } = useApp();
  const { accounts, categories } = useLookups();
  const editing = txEditor.transaction;
  const activeAccounts = useMemo(
    () => (accounts.data ?? []).filter((a) => !a.archived || a.id === editing?.account_id),
    [accounts.data, editing],
  );

  const [form, setForm] = useState<FormState>(() => initialState());
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  useEffect(() => {
    if (txEditor.open) {
      setForm(initialState(editing, txEditor.defaultType, activeAccounts[0]?.id));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txEditor.open, editing]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const cats = (categories.data ?? []).filter((c) => c.kind === form.type);
  const isTransfer = form.type === "transferencia";
  const installments = Number(form.installments) || 1;
  const amount = parseMoney(form.amount);

  const save = useMutation({
    mutationFn: (body: TransactionInput): Promise<unknown> =>
      editing
        ? api<Transaction>(`/transactions/${editing.id}`, { method: "PUT", body })
        : api<Transaction[]>("/transactions", { method: "POST", body }),
    onSuccess: () => {
      invalidateFinance();
      toast.success(editing ? "Lançamento atualizado" : "Lançamento criado");
      closeTransaction();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!form.description.trim()) errs.description = "Informe uma descrição";
    if (!(amount > 0)) errs.amount = "Informe um valor válido, ex.: 150,90";
    if (!form.account_id) errs.account_id = "Escolha uma conta";
    if (isTransfer && !form.destination_account_id) errs.destination_account_id = "Escolha o destino";
    if (isTransfer && form.destination_account_id === form.account_id)
      errs.destination_account_id = "Destino deve ser diferente da origem";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    save.mutate({
      type: form.type,
      description: form.description.trim(),
      amount,
      date: form.date,
      paid: form.paid,
      account_id: Number(form.account_id),
      destination_account_id: isTransfer ? Number(form.destination_account_id) : null,
      category_id: !isTransfer && form.category_id ? Number(form.category_id) : null,
      notes: form.notes.trim() || null,
      ...(editing ? {} : { installments: isTransfer ? 1 : installments }),
    });
  }

  const paidLabel =
    form.type === "receita" ? "Recebido" : form.type === "despesa" ? "Pago" : "Efetivada";

  return (
    <Modal
      open={txEditor.open}
      onClose={closeTransaction}
      title={editing ? "Editar lançamento" : "Novo lançamento"}
      footer={
        <>
          <Button variant="secondary" onClick={closeTransaction}>
            Cancelar
          </Button>
          <Button type="submit" form="tx-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="tx-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                set("type", t.value);
                set("category_id", "");
              }}
              className={clsx(
                "rounded-lg py-2 text-sm font-medium transition",
                form.type === t.value
                  ? t.active + " shadow-sm"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Field
          label={installments > 1 ? "Valor total" : "Valor"}
          error={errors.amount}
          hint={
            installments > 1 && amount > 0
              ? `${installments}x de aprox. ${(amount / installments).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
              : undefined
          }
        >
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
              R$
            </span>
            <Input
              inputMode="decimal"
              placeholder="0,00"
              autoFocus
              className="h-12 pl-10 text-lg font-semibold tabular"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value)}
            />
          </div>
        </Field>

        <Field label="Descrição" error={errors.description}>
          <Input
            placeholder={isTransfer ? "Ex.: Reserva de emergência" : "Ex.: Supermercado"}
            value={form.description}
            maxLength={200}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data">
            <Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} required />
          </Field>
          {!isTransfer ? (
            <Field label="Categoria">
              <Select value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
                <option value="">Sem categoria</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <div />
          )}
        </div>

        <div className={clsx("grid gap-3", isTransfer && "grid-cols-2")}>
          <Field label={isTransfer ? "De" : "Conta"} error={errors.account_id}>
            <Select value={form.account_id} onChange={(e) => set("account_id", e.target.value)}>
              <option value="">Selecione…</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          {isTransfer && (
            <Field label="Para" error={errors.destination_account_id}>
              <Select
                value={form.destination_account_id}
                onChange={(e) => set("destination_account_id", e.target.value)}
              >
                <option value="">Selecione…</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <p className="text-sm font-medium">{paidLabel}</p>
            <p className="text-xs text-slate-500">
              {form.paid ? "Já movimentou o saldo da conta" : "Fica pendente, não altera o saldo"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.paid}
            onClick={() => set("paid", !form.paid)}
            className={clsx(
              "relative h-6 w-11 shrink-0 rounded-full transition",
              form.paid ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600",
            )}
          >
            <span
              className={clsx(
                "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
                form.paid ? "left-[22px]" : "left-0.5",
              )}
            />
          </button>
        </div>

        {!editing && !isTransfer && (
          <Field label="Parcelas" hint="Gera um lançamento por mês. As parcelas futuras ficam pendentes.">
            <Select value={form.installments} onChange={(e) => set("installments", e.target.value)}>
              <option value="1">À vista</option>
              {Array.from({ length: 47 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>
                  {n}x
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="Observações">
          <textarea
            className="input h-auto min-h-[72px] py-2"
            value={form.notes}
            maxLength={2000}
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
