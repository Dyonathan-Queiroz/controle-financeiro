import { QueryClient } from "@tanstack/react-query";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown };

export async function api<T>(path: string, { method = "GET", body }: Options = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    let message = "Algo deu errado. Tente novamente.";
    const detail = data?.detail;
    if (typeof detail === "string") message = detail;
    else if (Array.isArray(detail)) message = detail.map((d: { msg: string }) => d.msg).join("; ");
    if (res.status === 401 && !path.startsWith("/auth/")) {
      queryClient.setQueryData(["me"], null);
    }
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

/** Invalida tudo que depende de lançamentos/saldos. */
export function invalidateFinance() {
  for (const key of ["transactions", "accounts", "dashboard", "budgets"]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}
