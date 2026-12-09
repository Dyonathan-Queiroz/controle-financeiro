import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, PiggyBank, Scale, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MonthPicker } from "@/components/MonthPicker";
import { TransactionRow } from "@/components/TransactionRow";
import { Card, EmptyState, PageLoader, ProgressBar } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import { useMe } from "@/lib/auth";
import { brl, brlCompact, monthLabel } from "@/lib/format";
import { useLookups } from "@/lib/queries";
import type { Dashboard as DashboardData } from "@/lib/types";

function Kpi({
  label,
  value,
  sub,
  icon,
  tone,
}: {
  label: string;
  value: number;
  sub?: ReactNode;
  icon: ReactNode;
  tone: "indigo" | "emerald" | "rose" | "slate";
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div
          className={clsx(
            "flex h-9 w-9 items-center justify-center rounded-xl",
            {
              indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400",
              emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
              rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
              slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
            }[tone],
          )}
        >
          {icon}
        </div>
      </div>
      <p className="tabular mt-3 text-2xl font-semibold tracking-tight">{brl(value)}</p>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  );
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      {label && <p className="mb-1 font-medium">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-500">{p.name}:</span>
          <span className="tabular font-medium">{brl(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { month } = useApp();
  const { data: user } = useMe();
  const { accountById, categoryById } = useLookups();
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", month],
    queryFn: () => api<DashboardData>(`/dashboard?month=${month}`),
    placeholderData: (prev) => prev,
  });

  const firstName = user?.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Olá, {firstName} 👋</h1>
          <p className="text-sm text-slate-500">Resumo de {monthLabel(month).toLowerCase()}</p>
        </div>
        <MonthPicker />
      </div>

      {isLoading || !data ? (
        <PageLoader />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="Saldo em contas"
              value={data.total_balance}
              icon={<Wallet className="h-[18px] w-[18px]" />}
              tone="indigo"
              sub="Saldo atual, sem cartões de crédito"
            />
            <Kpi
              label="Receitas"
              value={data.income.realized}
              icon={<ArrowUpRight className="h-[18px] w-[18px]" />}
              tone="emerald"
              sub={<>Previsto: <span className="tabular">{brl(data.income.planned)}</span></>}
            />
            <Kpi
              label="Despesas"
              value={data.expense.realized}
              icon={<ArrowDownRight className="h-[18px] w-[18px]" />}
              tone="rose"
              sub={<>Previsto: <span className="tabular">{brl(data.expense.planned)}</span></>}
            />
            <Kpi
              label="Resultado do mês"
              value={data.result_realized}
              icon={<PiggyBank className="h-[18px] w-[18px]" />}
              tone="slate"
              sub={
                data.savings_rate !== null ? (
                  <span className={data.savings_rate >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    Taxa de poupança: {data.savings_rate.toFixed(1)}%
                  </span>
                ) : (
                  <>Previsto: <span className="tabular">{brl(data.result_planned)}</span></>
                )
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-3">
              <h2 className="font-semibold">Receitas x Despesas</h2>
              <p className="text-xs text-slate-500">Últimos 6 meses, por competência</p>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.history.map((h) => ({ ...h, label: monthLabel(h.month, true) }))}
                    barGap={4}
                  >
                    <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-800" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} className="text-xs" tick={{ fill: "#94a3b8" }} />
                    <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={brlCompact} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.1)" }} />
                    <Bar dataKey="income" name="Receitas" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="expense" name="Despesas" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 lg:col-span-2">
              <h2 className="font-semibold">Despesas por categoria</h2>
              <p className="text-xs text-slate-500">Previstas + realizadas no mês</p>
              {data.expenses_by_category.length === 0 ? (
                <EmptyState icon={<PieChartIcon />} title="Sem despesas neste mês" />
              ) : (
                <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
                  <div className="h-44 w-44 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.expenses_by_category}
                          dataKey="amount"
                          nameKey="name"
                          innerRadius="62%"
                          outerRadius="100%"
                          paddingAngle={2}
                          stroke="none"
                        >
                          {data.expenses_by_category.map((c) => (
                            <Cell key={c.name} fill={c.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="w-full space-y-2">
                    {data.expenses_by_category.slice(0, 6).map((c) => {
                      const pct = (c.amount / data.expense.planned) * 100;
                      return (
                        <li key={c.name} className="flex items-center gap-2 text-sm">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                          <span className="flex-1 truncate">{c.name}</span>
                          <span className="text-xs text-slate-400">{pct.toFixed(0)}%</span>
                          <span className="tabular w-24 text-right font-medium">{brl(c.amount)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="overflow-hidden lg:col-span-3">
              <div className="px-5 pt-5">
                <h2 className="font-semibold">Contas a pagar e receber</h2>
                <p className="text-xs text-slate-500">Pendências até o fim do mês, incluindo atrasadas</p>
              </div>
              {data.pending.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-6 w-6" />}
                  title="Tudo em dia!"
                  description="Nenhum lançamento pendente até o fim deste mês."
                />
              ) : (
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.pending.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      accountById={accountById}
                      categoryById={categoryById}
                      showDate
                    />
                  ))}
                </div>
              )}
            </Card>

            <div className="space-y-4 lg:col-span-2">
              <Card className="p-5">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-slate-400" />
                  <h2 className="font-semibold">Patrimônio</h2>
                </div>
                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Ativos</dt>
                    <dd className="tabular font-medium text-emerald-600 dark:text-emerald-400">{brl(data.assets)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Passivos (dívidas)</dt>
                    <dd className="tabular font-medium text-rose-600 dark:text-rose-400">−{brl(data.liabilities)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <dt className="font-medium">Patrimônio líquido</dt>
                    <dd className="tabular text-base font-semibold">{brl(data.net_worth)}</dd>
                  </div>
                </dl>
              </Card>

              <Card className="p-5">
                <h2 className="font-semibold">Orçamento do mês</h2>
                {data.budget_total > 0 ? (
                  <>
                    <div className="mt-4 flex items-baseline justify-between text-sm">
                      <span className="tabular font-semibold">{brl(data.expense.planned)}</span>
                      <span className="tabular text-slate-500">de {brl(data.budget_total)}</span>
                    </div>
                    <ProgressBar className="mt-2" value={data.expense.planned} max={data.budget_total} />
                    <p className="mt-2 text-xs text-slate-500">
                      {data.budget_total - data.expense.planned >= 0
                        ? `Restam ${brl(data.budget_total - data.expense.planned)} no orçamento`
                        : `Orçamento estourado em ${brl(data.expense.planned - data.budget_total)}`}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    Nenhum orçamento definido. Defina limites na página Orçamentos.
                  </p>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function PieChartIcon() {
  return <PiggyBank className="h-6 w-6" />;
}
