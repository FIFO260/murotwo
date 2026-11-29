"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

type ServerActionResult = { error: string | null };

/**
 * One-shot Server Action (archive, delete, toggle) with no form — reports
 * the result via a toast instead of inline form state, which is what
 * useFormDialog is for.
 */
export function useServerAction<Args extends unknown[]>(
  action: (...args: Args) => Promise<ServerActionResult>,
  options?: { successMessage?: string; onSuccess?: () => void },
): { run: (...args: Args) => Promise<void>; isPending: boolean } {
  const [isPending, setIsPending] = useState(false);

  const run = useCallback(
    async (...args: Args) => {
      setIsPending(true);
      try {
        const result = await action(...args);
        if (result.error) {
          toast.error(result.error);
          return;
        }
        if (options?.successMessage) {
          toast.success(options.successMessage);
        }
        options?.onSuccess?.();
      } finally {
        setIsPending(false);
      }
    },
    [action, options],
  );

  return { run, isPending };
}
