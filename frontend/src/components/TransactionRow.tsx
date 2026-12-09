import { useMutation } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowLeftRight, Check, Circle, Repeat } from "lucide-react";
import { toast } from "sonner";
import { api, invalidateFinance } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import { useMe } from "@/lib/auth";
import { useHousehold } from "@/lib/queries";
import { brl, formatDate } from "@/lib/format";
import type { Account, Category, Transaction } from "@/lib/types";
import { Badge } from "./ui";

export function useTogglePaid() {
  return useMutation({
    mutationFn: (tx: Transaction) =>
      api<Transaction>(`/transactions/${tx.id}/paid`, { method: "PATCH", body: { paid: !tx.paid } }),
    onSuccess: (tx) => {
      invalidateFinance();
      toast.success(tx.paid ? "Marcado como efetivado" : "Marcado como pendente");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function TransactionRow({
  tx,
  accountById,
  categoryById,
  showDate,
  onDelete,
}: {
  tx: Transaction;
  accountById: Map<number, Account>;
  categoryById: Map<number, Category>;
  showDate?: boolean;
  onDelete?: (tx: Transaction) => void;
}) {
  const { openEditTransaction } = useApp();
  const toggle = useTogglePaid();
  const { data: me } = useMe();
  const { data: household } = useHousehold();
  // Em conta conjunta, mostra quem lançou quando não foi o usuário logado
  const author =
    household && household.members.length > 1 && tx.user_id && tx.user_id !== me?.id
      ? household.members.find((m) => m.id === tx.user_id)?.name.split(" ")[0]
      : undefined;
  const cat = tx.category_id ? categoryById.get(tx.category_id) : undefined;
  const acc = accountById.get(tx.account_id);
  const dest = tx.destination_account_id ? accountById.get(tx.destination_account_id) : undefined;
  const isTransfer = tx.type === "transferencia";
  const color = isTransfer ? "#6366f1" : (cat?.color ?? "#94a3b8");
  const overdue = !tx.paid && new Date(tx.date + "T23:59:59") < new Date();

  return (
    <div className="group flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
      <button
        onClick={() => openEditTransaction(tx)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold"
          style={{ backgroundColor: color + "1f", color }}
        >
          {isTransfer ? <ArrowLeftRight className="h-4 w-4" /> : (cat?.name ?? "?").charAt(0)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium">{tx.description}</p>
            {tx.installment_total && <Repeat className="h-3 w-3 shrink-0 text-slate-400" />}
          </div>
          <p className="truncate text-xs text-slate-500">
            {showDate && <>{formatDate(tx.date)} · </>}
            {isTransfer
              ? `${acc?.name ?? "?"} → ${dest?.name ?? "?"}`
              : `${cat?.name ?? "Sem categoria"} · ${acc?.name ?? "?"}`}
            {author && <span className="text-indigo-500 dark:text-indigo-400"> · por {author}</span>}
          </p>
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-3">
        <div className="text-right">
          <p
            className={clsx(
              "tabular text-sm font-semibold",
              tx.type === "receita" && "text-emerald-600 dark:text-emerald-400",
              tx.type === "despesa" && "text-slate-900 dark:text-slate-100",
              isTransfer && "text-indigo-600 dark:text-indigo-400",
            )}
          >
            {tx.type === "despesa" ? "−" : tx.type === "receita" ? "+" : ""}
            {brl(tx.amount)}
          </p>
          {!tx.paid && (
            <Badge tone={overdue ? "rose" : "amber"}>{overdue ? "Atrasado" : "Pendente"}</Badge>
          )}
        </div>
        <button
          onClick={() => toggle.mutate(tx)}
          disabled={toggle.isPending}
          title={tx.paid ? "Marcar como pendente" : "Marcar como efetivado"}
          className={clsx(
            "flex h-8 w-8 items-center justify-center rounded-full border transition",
            tx.paid
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-slate-300 text-slate-300 hover:border-emerald-500 hover:text-emerald-500 dark:border-slate-600",
          )}
        >
          {tx.paid ? <Check className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
        </button>
        {onDelete && (
          <button
            onClick={() => onDelete(tx)}
            className="hidden text-xs text-slate-400 hover:text-rose-600 group-hover:block"
          >
            Excluir
          </button>
        )}
      </div>
    </div>
  );
}
