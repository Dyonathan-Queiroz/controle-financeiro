import { Eye, EyeOff, PieChart, ShieldCheck, Target, TrendingUp } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { useAuthConfig, useLogin, useRegister } from "@/lib/auth";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isLogin = mode === "login";
  const login = useLogin();
  const register = useRegister();
  const { data: config } = useAuthConfig();
  const allowRegistration = config?.allow_registration ?? false;
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = login.isPending || register.isPending;

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isLogin && password.length < 8) {
      setError("A senha deve ter pelo menos 8 caracteres.");
      return;
    }
    const onError = (err: Error) => setError(err.message);
    const user = username.trim().toLowerCase();
    if (isLogin) login.mutate({ username: user, password }, { onError });
    else
      register.mutate(
        { name, username: user, password },
        { onError, onSuccess: () => toast.success("Conta criada! Bem-vindo(a).") },
      );
  }

  if (!isLogin && config && !allowRegistration) return <Navigate to="/login" replace />;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <TrendingUp className="h-5 w-5" />
          </div>
          <span className="text-xl font-semibold">Finanças</span>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Seu dinheiro organizado, do jeito que um contador faria.
          </h1>
          <ul className="mt-10 space-y-5 text-white/90">
            {[
              [PieChart, "Previsto x realizado", "Veja o que já entrou e saiu e o que ainda está por vir."],
              [Target, "Orçamentos por categoria", "Defina limites mensais e acompanhe em tempo real."],
              [ShieldCheck, "Patrimônio líquido", "Saldo das contas, dívidas do cartão e seu patrimônio real."],
            ].map(([Icon, title, desc]) => {
              const I = Icon as typeof PieChart;
              return (
                <li key={title as string} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <I className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium">{title as string}</p>
                    <p className="text-sm text-white/70">{desc as string}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">Controle financeiro pessoal</p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
              <TrendingUp className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold">Finanças</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {isLogin ? "Entrar na sua conta" : "Criar sua conta"}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {isLogin ? "Bem-vindo de volta! Informe seus dados." : "Leva menos de um minuto."}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            {!isLogin && (
              <Field label="Nome">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </Field>
            )}
            <Field
              label="Usuário"
              hint={!isLogin ? "Letras minúsculas, números, ponto, hífen ou sublinhado" : undefined}
            >
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                minLength={isLogin ? undefined : 3}
                maxLength={50}
                pattern={isLogin ? undefined : "[a-zA-Z0-9._\\-]{3,50}"}
              />
            </Field>
            <Field label="Senha" hint={!isLogin ? "Mínimo de 8 caracteres" : undefined}>
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  required
                  maxLength={72}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showPw ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" loading={pending}>
              {isLogin ? "Entrar" : "Criar conta"}
            </Button>
          </form>

          {(allowRegistration || !isLogin) && (
            <p className="mt-6 text-center text-sm text-slate-500">
              {isLogin ? "Ainda não tem conta? " : "Já tem conta? "}
              <Link
                to={isLogin ? "/cadastro" : "/login"}
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {isLogin ? "Cadastre-se" : "Entrar"}
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
