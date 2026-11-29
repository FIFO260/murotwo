"use client";

import { Upload } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { ResponsiveFormOverlay } from "@/components/finance/ResponsiveFormOverlay";
import { GlassButton, GlassInput, ProgressBar } from "@/components/glass";
import { finalizeBackgroundUpload, requestBackgroundUpload } from "@/lib/background/actions";
import {
  classifyFile,
  PrepareError,
  preparePhoto,
  prepareVideo,
  putToSignedUrl,
  type PreparedBackground,
} from "@/lib/background/client";
import { formatBytes } from "@/lib/format";
import { BACKGROUND_INPUT_ACCEPT } from "@/lib/settings/background-files";
import { cn } from "@/lib/utils";

type Step =
  | { state: "idle" }
  | { state: "preparing"; fileName: string }
  | { state: "ready"; fileName: string; prepared: PreparedBackground; name: string }
  | { state: "uploading"; fileName: string; prepared: PreparedBackground; name: string; progress: number }
  | { state: "error"; fileName: string; message: string };

function baseName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").slice(0, 60) || "Pozadie";
}

/** The gallery's last tile: pick → prepare in the browser → confirm → upload straight to Storage → finalize. */
export function BackgroundUploadTile({ full }: { full: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ state: "idle" });
  const limitId = useId();
  const nameId = useId();
  const previewUrl = step.state === "ready" || step.state === "uploading" ? step.prepared.previewUrl : null;

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function onFile(file: File) {
    const kind = classifyFile(file);
    if (!kind) {
      setStep({
        state: "error",
        fileName: file.name,
        message: "Tento súbor nevieme použiť. Nahraj fotku (JPEG, PNG, WebP, HEIC) alebo video MP4 či MOV.",
      });
      return;
    }
    setStep({ state: "preparing", fileName: file.name });
    try {
      const prepared = kind.kind === "video" ? await prepareVideo(file, kind.videoType!) : await preparePhoto(file);
      setStep({ state: "ready", fileName: file.name, prepared, name: baseName(file.name) });
    } catch (error) {
      setStep({
        state: "error",
        fileName: file.name,
        message: error instanceof PrepareError ? error.message : "Súbor sa nepodarilo spracovať.",
      });
    }
  }

  async function upload() {
    if (step.state !== "ready") return;
    const { prepared, name, fileName } = step;
    const fail = (message: string) => setStep({ state: "error", fileName, message });
    setStep({ ...step, state: "uploading", progress: 5 });

    const request = await requestBackgroundUpload({
      kind: prepared.kind,
      mimeType: prepared.mimeType,
      sizeBytes: prepared.file.size,
    });
    if (request.error !== null) return fail(request.error);
    try {
      setStep({ ...step, state: "uploading", progress: 15 });
      await putToSignedUrl(request.targets.thumb.signedUrl, prepared.thumb, "image/jpeg");
      if (request.targets.poster && prepared.poster) {
        await putToSignedUrl(request.targets.poster.signedUrl, prepared.poster, "image/jpeg");
      }
      setStep({ ...step, state: "uploading", progress: 30 });
      await putToSignedUrl(request.targets.file.signedUrl, prepared.file, prepared.mimeType);
    } catch (error) {
      return fail(error instanceof PrepareError ? error.message : "Nahrávanie zlyhalo. Skús to znova.");
    }
    setStep({ ...step, state: "uploading", progress: 90 });
    const result = await finalizeBackgroundUpload({
      id: request.id,
      kind: prepared.kind,
      mimeType: prepared.mimeType,
      name,
      width: prepared.width,
      height: prepared.height,
      minScrimPct: prepared.minScrimPct,
    });
    if (result.error) return fail(result.error);
    toast.success(`Pozadie „${name.trim()}“ je nahraté a použité.`);
    setStep({ state: "idle" });
  }

  const close = () => setStep({ state: "idle" });
  const busy = step.state === "preparing" || step.state === "uploading";

  return (
    <>
      <button
        type="button"
        aria-disabled={full || busy}
        aria-describedby={full ? limitId : undefined}
        onClick={() => {
          if (!full && !busy) input.current?.click();
        }}
        className={cn(
          "flex aspect-[16/10] flex-col items-center justify-center gap-1 rounded-glass-sm bg-white/5 px-3 text-center",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
          full
            ? "cursor-not-allowed text-text-disabled"
            : "text-text-secondary hover:bg-white/10 hover:text-text-primary",
        )}
      >
        <Upload className="size-5" aria-hidden />
        <span className="text-sm font-medium">
          {step.state === "preparing" ? "Spracúvam…" : "Nahrať fotku alebo video"}
        </span>
      </button>
      {full && (
        <p id={limitId} className="col-span-full text-sm text-warning">
          Máš 5 pozadí — najprv jedno zmaž.
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept={BACKGROUND_INPUT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Súbor pozadia"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void onFile(file);
        }}
      />

      <ResponsiveFormOverlay
        open={step.state === "ready" || step.state === "uploading" || step.state === "error"}
        onClose={() => {
          if (step.state !== "uploading") close();
        }}
        title={step.state === "error" ? "Pozadie sa nedá nahrať" : "Nahrať pozadie"}
        description={"fileName" in step ? step.fileName : ""}
      >
        <div className="mt-4 flex flex-col gap-4">
          {step.state === "error" ? (
            <p role="alert" className="rounded-glass-sm bg-negative/10 px-3 py-2 text-sm text-negative">
              {step.message}
            </p>
          ) : step.state === "ready" || step.state === "uploading" ? (
            <>
              <div className="relative aspect-[16/10] overflow-hidden rounded-glass-sm bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
                <img src={step.prepared.previewUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={nameId} className="text-sm font-medium text-text-primary">
                  Názov
                </label>
                <GlassInput
                  id={nameId}
                  value={step.name}
                  maxLength={60}
                  disabled={step.state === "uploading"}
                  onChange={(event) => step.state === "ready" && setStep({ ...step, name: event.target.value })}
                />
              </div>
              <p className="text-sm tabular-nums text-text-muted">
                {step.prepared.kind === "video" ? "Video" : "Fotka (JPEG)"} · {step.prepared.width} ×{" "}
                {step.prepared.height} · {formatBytes(step.prepared.file.size)}
                {step.prepared.kind === "video"
                  ? " z max. 25 MB. Ideálne 720p a pod 10 MB — každé nové zariadenie si ho raz stiahne."
                  : ". Polohu a ďalšie údaje z fotky (EXIF) sme zahodili."}{" "}
                Stmavenie najmenej {step.prepared.minScrimPct} %, aby sa text na skle dal čítať.
              </p>
              {step.state === "uploading" && <ProgressBar value={step.progress} label="Nahrávanie pozadia" />}
            </>
          ) : null}
          <div className="flex justify-end gap-2">
            <GlassButton type="button" variant="ghost" onClick={close} disabled={step.state === "uploading"}>
              {step.state === "error" ? "Zavrieť" : "Zrušiť"}
            </GlassButton>
            {(step.state === "ready" || step.state === "uploading") && (
              <GlassButton
                type="button"
                onClick={upload}
                disabled={step.state === "uploading" || !step.name.trim()}
              >
                {step.state === "uploading" ? "Nahrávam…" : "Nahrať a použiť"}
              </GlassButton>
            )}
          </div>
        </div>
      </ResponsiveFormOverlay>
    </>
  );
}
