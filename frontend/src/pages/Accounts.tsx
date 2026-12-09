import { useMutation } from "@tanstack/react-query";
import clsx from "clsx";
import { Archive, CreditCard, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  ColorPicker,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
} from "@/components/ui";
import { api, invalidateFinance } from "@/lib/api";
import { brl, moneyInput, parseMoney } from "@/lib/format";
import { useAccounts } from "@/lib/queries";
import { ACCOUNT_TYPES, PALETTE, type Account, type AccountType } from "@/lib/types";

function AccountForm({ account, open, onClose }: { account?: Account; open: boolean; onClose: () => void }) {
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "corrente");
  const [initial, setInitial] = useState(account ? moneyInput(account.initial_balance) : "0,00");
  const [color, setColor] = useState(account?.color ?? PALETTE[0]);
  const [archived, setArchived] = useState(account?.archived ?? false);
  const [error, setError] = useState<string>();

  const save = useMutation({
    mutationFn: (body: object) =>
      account
        ? api(`/accounts/${account.id}`, { method: "PUT", body })
        : api("/accounts", { method: "POST", body }),
    onSuccess: () => {
      invalidateFinance();
      toast.success(account ? "Conta atualizada" : "Conta criada");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseMoney(initial || "0");
    if (Number.isNaN(value)) return setError("Valor inválido");
    save.mutate({ name: name.trim(), type, initial_balance: value, color, archived });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? "Editar conta" : "Nova conta"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="account-form" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={submit} className="space-y-4">
        <Field label="Nome">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" required maxLength={80} autoFocus />
        </Field>
        <Field label="Tipo">
          <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {Object.entries(ACCOUNT_TYPES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Saldo inicial"
          error={error}
          hint={type === "cartao_credito" ? "Para fatura em aberto, use valor negativo (ex.: -350,00)." : "Saldo da conta antes do primeiro lançamento."}
        >
          <Input inputMode="decimal" value={initial} onChange={(e) => setInitial(e.target.value)} className="tabular" />
        </Field>
        <Field label="Cor">
          <ColorPicker value={color} onChange={setColor} colors={PALETTE} />
        </Field>
        {account && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} className="h-4 w-4 rounded accent-indigo-600" />
            Arquivada (some dos formulários, mas mantém o histórico)
          </label>
        )}
      </form>
    </Modal>
  );
}

export function Accounts() {
  const { data, isLoading } = useAccounts();
  const [editing, setEditing] = useState<Account | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Account | null>(null);

  const del = useMutation({
    mutationFn: (id: number) => api(`/accounts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateFinance();
      toast.success("Conta excluída");
      setToDelete(null);
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setToDelete(null);
    },
  });

  const openForm = (a?: Account) => {
    setEditing(a);
    setFormOpen(true);
  };

  const active = (data ?? []).filter((a) => !a.archived);
  const archived = (data ?? []).filter((a) => a.archived);
  const total = active.filter((a) => a.type !== "cartao_credito").reduce((s, a) => s + a.balance, 0);
  const cards = active.filter((a) => a.type === "cartao_credito").reduce((s, a) => s + a.balance, 0);

  const renderCard = (a: Account) => (
    <Card key={a.id} className={clsx("group relative overflow-hidden p-5", a.archived && "opacity-60")}>
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: a.color }} />
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: a.color + "1f", color: a.color }}>
            {a.type === "cartao_credito" ? <CreditCard className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
          </div>
          <div>
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-slate-500">{ACCOUNT_TYPES[a.type]}</p>
          </div>
        </div>
        <div className="flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
          <Button variant="ghost" size="icon" onClick={() => openForm(a)} aria-label="Editar">
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setToDelete(a)} aria-label="Excluir">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <p className={clsx("tabular mt-5 text-2xl font-semibold tracking-tight", a.balance < 0 && "text-rose-600 dark:text-rose-400")}>
        {brl(a.balance)}
      </p>
      <p className="text-xs text-slate-500">{a.type === "cartao_credito" && a.balance < 0 ? "Fatura em aberto" : "Saldo atual"}</p>
      {a.archived && (
        <div className="mt-2">
          <Badge>
            <Archive className="mr-1 h-3 w-3" /> Arquivada
          </Badge>
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contas</h1>
          <p className="text-sm text-slate-500">Onde o seu dinheiro está</p>
        </div>
        <Button onClick={() => openForm()}>
          <Plus className="h-4 w-4" /> Nova conta
        </Button>
      </div>

      {isLoading ? (
        <PageLoader />
      ) : !data?.length ? (
        <Card>
          <EmptyState icon={<Wallet className="h-6 w-6" />} title="Nenhuma conta" description="Cadastre suas contas bancárias, carteira e cartões." />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white dark:border-transparent">
              <p className="text-sm text-white/70">Saldo total em contas</p>
              <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{brl(total)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-sm text-slate-500">Faturas de cartão</p>
              <p className={clsx("tabular mt-1 text-3xl font-semibold tracking-tight", cards < 0 && "text-rose-600 dark:text-rose-400")}>
                {brl(cards)}
              </p>
            </Card>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{active.map(renderCard)}</div>
          {archived.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-medium text-slate-500">Arquivadas</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{archived.map(renderCard)}</div>
            </>
          )}
        </>
      )}

      {formOpen && <AccountForm key={editing?.id ?? "new"} account={editing} open={formOpen} onClose={() => setFormOpen(false)} />}

      <ConfirmDialog
        open={!!toDelete}
        title="Excluir conta"
        message={`Excluir a conta "${toDelete?.name}"? Só é possível excluir contas sem lançamentos. Se ela já tiver histórico, arquive-a.`}
        loading={del.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}
