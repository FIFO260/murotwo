"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { login } from "@/lib/auth/actions";
import { BACKGROUND_CACHE } from "@/lib/background/playback";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";
import { GlassButton } from "@/components/glass/GlassButton";
import { GlassCard } from "@/components/glass/GlassCard";
import { GlassInput } from "@/components/glass/GlassInput";

export default function PrihlaseniePage() {
  const reduceMotion = useReducedMotion();
  // Signed out → the custom background cached on this device goes too (CustomBackgroundLayer).
  useEffect(() => {
    void caches?.delete(BACKGROUND_CACHE).catch(() => {});
  }, []);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginInput) => {
    setServerError(null);
    const result = await login(data);
    if (result.error) {
      setServerError(result.error);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <motion.p
        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0.12 : 0.3, ease: "easeOut" }}
        className="font-display text-lg font-semibold text-text-secondary"
      >
        Life Dashboard
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0.12 : 0.35, ease: "easeOut", delay: reduceMotion ? 0 : 0.05 }}
        className="w-full max-w-sm"
      >
        <GlassCard>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5 text-text-primary">
            <h1 className="text-center font-display text-2xl font-semibold">Prihlásenie</h1>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="email" className="text-sm text-text-secondary">
                  Email
                </label>
                <GlassInput id="email" type="email" autoComplete="email" {...register("email")} />
                {errors.email && <p className="text-sm text-negative">{errors.email.message}</p>}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="password" className="text-sm text-text-secondary">
                  Heslo
                </label>
                <GlassInput
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  {...register("password")}
                />
                {errors.password && <p className="text-sm text-negative">{errors.password.message}</p>}
              </div>
            </div>

            {serverError && <p className="text-sm text-negative">{serverError}</p>}

            <GlassButton type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? "Prihlasujem…" : "Prihlásiť sa"}
            </GlassButton>
          </form>
        </GlassCard>
      </motion.div>
    </main>
  );
}
