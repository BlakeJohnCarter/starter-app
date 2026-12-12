import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteMyAccount, exportMyData } from "./api";

/** Saves the export as a JSON file. No query cache: an export is a one-off download. */
export function useExportMyData() {
  return useMutation({
    mutationFn: exportMyData,
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: `my-data-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}

export function useDeleteMyAccount() {
  const client = useQueryClient();
  return useMutation({ mutationFn: deleteMyAccount, onSuccess: () => client.clear() });
}
