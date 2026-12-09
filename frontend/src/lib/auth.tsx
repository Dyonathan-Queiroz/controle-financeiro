import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError, queryClient } from "./api";
import type { User } from "./types";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<User>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

function onAuthenticated(user: User) {
  queryClient.clear();
  queryClient.setQueryData(["me"], user);
}

export function useAuthConfig() {
  return useQuery({
    queryKey: ["auth-config"],
    queryFn: () => api<{ allow_registration: boolean }>("/auth/config"),
    staleTime: Infinity,
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: (data: { username: string; password: string }) =>
      api<User>("/auth/login", { method: "POST", body: data }),
    onSuccess: onAuthenticated,
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (data: { name: string; username: string; password: string }) =>
      api<User>("/auth/register", { method: "POST", body: data }),
    onSuccess: onAuthenticated,
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: () => api<void>("/auth/logout", { method: "POST" }),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(["me"], null);
    },
  });
}
