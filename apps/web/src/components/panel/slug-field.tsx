"use client";
// Campo do link da loja com checagem ao vivo (regras + disponibilidade).
import { cn } from "cn";
import { CheckIcon, Loader2Icon, XIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { checkSlugAvailability } from "@/app/painel/loja/actions";
import { Field } from "@/components/panel/form";
import { Input } from "@/components/ui/input";
import {
  SLUG_PROBLEM_MESSAGES,
  sanitizeSlugInput,
  validateSlug,
} from "@/lib/panel/slug";

export type SlugStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "invalid";

export function SlugField({
  value,
  onChange,
  onStatusChange,
  host,
  currentSlug = null,
  disabled = false,
  hint,
}: {
  value: string;
  onChange: (slug: string) => void;
  onStatusChange?: (status: SlugStatus) => void;
  /** "capaki.com.br/" mostrado antes do campo. */
  host: string;
  /** Link atual da loja (não precisa checar). */
  currentSlug?: string | null;
  disabled?: boolean;
  hint?: string;
}) {
  const id = useId();
  const [status, setStatus] = useState<SlugStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    if (!value || value === currentSlug) {
      setStatus("idle");
      setMessage(null);
      return;
    }
    const problem = validateSlug(value);
    if (problem) {
      setStatus("invalid");
      setMessage(SLUG_PROBLEM_MESSAGES[problem]);
      return;
    }
    setStatus("checking");
    setMessage(null);
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkSlugAvailability(value);
      if (cancelled) return;
      setStatus(result.available ? "available" : "taken");
      setMessage(result.available ? "Link disponível!" : result.message);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, currentSlug]);

  const bad = status === "invalid" || status === "taken";
  return (
    <Field label="Link da loja" htmlFor={id}>
      <div
        className={cn(
          "flex h-11 items-center overflow-hidden rounded-xl border border-input bg-background transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
          bad && "border-destructive focus-within:ring-destructive/20",
          disabled && "opacity-60",
        )}
      >
        <span className="shrink-0 pl-3 text-sm text-muted-foreground">
          {host}
        </span>
        <Input
          id={id}
          value={value}
          disabled={disabled}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => onChange(sanitizeSlugInput(e.target.value))}
          aria-invalid={bad || undefined}
          className="h-full min-w-0 flex-1 rounded-none border-0 px-0.5 text-base shadow-none focus-visible:ring-0 md:text-base"
        />
        <span className="flex w-10 shrink-0 justify-center">
          {status === "checking" ? (
            <Loader2Icon className="size-4.5 animate-spin text-muted-foreground" />
          ) : status === "available" ? (
            <CheckIcon className="size-5 text-emerald-600" />
          ) : bad ? (
            <XIcon className="size-5 text-destructive" />
          ) : null}
        </span>
      </div>
      <p
        className={cn(
          "text-xs",
          bad
            ? "text-destructive"
            : status === "available"
              ? "text-emerald-700"
              : "text-muted-foreground",
        )}
        aria-live="polite"
      >
        {message ?? hint ?? "Só letras minúsculas, números e hífen."}
      </p>
    </Field>
  );
}
