import { QueryClient } from "@tanstack/react-query";

/** Defaults learned the hard way: no refetch storm on tab focus, 30s freshness. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});
