import { useQueryClient } from "@tanstack/react-query";
import { useGetAccount, getGetAccountQueryKey, type Account } from "@workspace/api-client-react";

export function useSession() {
  const q = useGetAccount({ query: { queryKey: getGetAccountQueryKey(), staleTime: 15000, retry: 1 } });
  return { ...q, account: q.data?.account ?? null };
}

/** Clears every cached query so no data leaks across accounts, then seeds the new session. */
export function useSessionSwap() {
  const qc = useQueryClient();
  return (account: Account | null) => {
    qc.clear();
    qc.setQueryData(getGetAccountQueryKey(), { account });
  };
}

export const dashboardFor = (a: Account) => (a.role === "charity" ? "/charity" : "/restaurant");
