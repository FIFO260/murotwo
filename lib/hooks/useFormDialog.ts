"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { useForm, type FieldValues, type Resolver, type UseFormReturn } from "react-hook-form";
import type { ZodType } from "zod";

type ServerActionResult = { error: string | null };

/**
 * RHF + Zod + a dialog's open state, generalized from the pattern hand-rolled
 * in app/prihlasenie/page.tsx. On success: close, reset the form, run
 * onSuccess (client-only follow-ups — revalidatePath already refreshes the
 * RSC tree). On error: dialog stays open, fields stay filled, serverError
 * is shown.
 */
export function useFormDialog<Input extends FieldValues>(options: {
  schema: ZodType<Input>;
  defaultValues?: Partial<Input>;
  action: (input: Input) => Promise<ServerActionResult>;
  onSuccess?: () => void;
}): {
  open: boolean;
  setOpen: (value: boolean) => void;
  form: UseFormReturn<Input>;
  onSubmit: (event: FormEvent) => void;
  isPending: boolean;
  serverError: string | null;
} {
  const [open, setOpenState] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const form = useForm<Input>({
    // zodResolver's generic inference doesn't line up with a caller-supplied
    // generic `Input` (vs. a concrete schema type) — safe at the call site
    // since `options.schema` already validates exactly `Input`.
    resolver: zodResolver(options.schema as never) as unknown as Resolver<Input>,
    defaultValues: options.defaultValues as never,
  });

  const setOpen = useCallback((value: boolean) => {
    setServerError(null);
    setOpenState(value);
  }, []);

  const onSubmit = form.handleSubmit(async (data) => {
    setServerError(null);
    setIsPending(true);
    try {
      const result = await options.action(data);
      if (result.error) {
        setServerError(result.error);
        return;
      }
      setOpenState(false);
      form.reset();
      options.onSuccess?.();
    } finally {
      setIsPending(false);
    }
  });

  return { open, setOpen, form, onSubmit, isPending, serverError };
}
