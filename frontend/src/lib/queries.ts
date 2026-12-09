import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Account, Category, Household } from "./types";

/** Família (conta conjunta) do usuário logado e seus membros. */
export const useHousehold = () =>
  useQuery({ queryKey: ["household"], queryFn: () => api<Household>("/auth/household"), staleTime: 5 * 60_000 });

export const useAccounts = () =>
  useQuery({ queryKey: ["accounts"], queryFn: () => api<Account[]>("/accounts") });

export const useCategories = () =>
  useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });

export function useLookups() {
  const accounts = useAccounts();
  const categories = useCategories();
  const accountById = new Map((accounts.data ?? []).map((a) => [a.id, a]));
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c]));
  return { accounts, categories, accountById, categoryById };
}
