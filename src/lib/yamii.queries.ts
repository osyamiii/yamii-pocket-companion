import { queryOptions, type QueryClient } from "@tanstack/react-query";

import { getSettings, getStats, listActivity } from "./yamii.functions";

export const statsQuery = queryOptions({
  queryKey: ["stats"],
  queryFn: () => getStats(),
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => getSettings(),
});

export const activityQuery = (type: string, limit: number) =>
  queryOptions({
    queryKey: ["activity", { type, limit }],
    queryFn: () => listActivity({ data: { type, limit } }),
  });

/** Call after any write: every list and counter may have changed. */
export function refreshData(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["stats"] }),
    queryClient.invalidateQueries({ queryKey: ["links"] }),
    queryClient.invalidateQueries({ queryKey: ["activity"] }),
    queryClient.invalidateQueries({ queryKey: ["settings"] }),
  ]);
}
