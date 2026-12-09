import clsx from "clsx";
import {
  ArrowLeftRight,
  CalendarPlus,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Sun,
  Tags,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useApp } from "@/lib/app-context";
import { useLogout, useMe } from "@/lib/auth";
import { useHousehold } from "@/lib/queries";
import { useTheme } from "@/lib/theme";
import { TransactionForm } from "./TransactionForm";
import { Button } from "./ui";

const NAV = [
  { to: "/", label: "Visão geral", short: "Visão", icon: LayoutDashboard, end: true },
  { to: "/lancamentos", label: "Lançamentos", short: "Lançam.", icon: ArrowLeftRight },
  { to: "/planejamento", label: "Planejamento", short: "Planejar", icon: CalendarPlus },
  { to: "/contas", label: "Contas", short: "Contas", icon: Wallet },
  { to: "/orcamentos", label: "Orçamentos", short: "Orçam.", icon: Target },
  { to: "/categorias", label: "Categorias", short: "Categ.", icon: Tags },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
        <TrendingUp className="h-5 w-5" />
      </div>
      <span className="text-lg font-semibold tracking-tight">Finanças</span>
    </div>
  );
}

export function Layout() {
  const { data: user } = useMe();
  const logout = useLogout();
  const { dark, toggle } = useTheme();
  const { openNewTransaction } = useApp();
  const { data: household } = useHousehold();
  const partners = (household?.members ?? []).filter((m) => m.id !== user?.id).map((m) => m.name.split(" ")[0]);

  const initials = (user?.name ?? "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-5 dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <Button className="mt-6 w-full" onClick={() => openNewTransaction()}>
          <Plus className="h-4 w-4" /> Novo lançamento
        </Button>
        <nav className="mt-6 flex-1 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                  isActive
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
                )
              }
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">
                {partners.length ? `Conta conjunta com ${partners.join(" e ")}` : `@${user?.username}`}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-1">
            <Button variant="ghost" size="sm" className="flex-1" onClick={toggle}>
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {dark ? "Claro" : "Escuro"}
            </Button>
            <Button variant="ghost" size="sm" className="flex-1" onClick={() => logout.mutate()}>
              <LogOut className="h-4 w-4" /> Sair
            </Button>
          </div>
        </div>
      </aside>

      {/* Topo (mobile) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 lg:hidden">
        <Logo />
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" onClick={toggle} aria-label="Alternar tema">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => logout.mutate()} aria-label="Sair">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
        <Outlet />
      </main>

      {/* Navegação inferior (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:hidden">
        {NAV.map(({ to, short, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx(
                "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium",
                isActive ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500",
              )
            }
          >
            <Icon className="h-5 w-5" />
            {short}
          </NavLink>
        ))}
      </nav>

      {/* Botão flutuante (mobile) */}
      <button
        onClick={() => openNewTransaction()}
        aria-label="Novo lançamento"
        className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xl shadow-indigo-600/30 transition active:scale-95 lg:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      <TransactionForm />
    </div>
  );
}
