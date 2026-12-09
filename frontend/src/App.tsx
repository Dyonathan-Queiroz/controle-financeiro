import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Layout } from "@/components/Layout";
import { Spinner } from "@/components/ui";
import { AppProvider } from "@/lib/app-context";
import { useMe } from "@/lib/auth";
import { Accounts } from "@/pages/Accounts";
import { AuthPage } from "@/pages/AuthPage";
import { Budgets } from "@/pages/Budgets";
import { Categories } from "@/pages/Categories";
import { Dashboard } from "@/pages/Dashboard";
import { Planning } from "@/pages/Planning";
import { Transactions } from "@/pages/Transactions";

export default function App() {
  const { data: user, isLoading } = useMe();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <>
      <Toaster richColors position="top-right" closeButton />
      {user ? (
        <AppProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="lancamentos" element={<Transactions />} />
              <Route path="planejamento" element={<Planning />} />
              <Route path="contas" element={<Accounts />} />
              <Route path="orcamentos" element={<Budgets />} />
              <Route path="categorias" element={<Categories />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppProvider>
      ) : (
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/cadastro" element={<AuthPage mode="register" />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      )}
    </>
  );
}
