"use client";
// Peças de formulário do painel: tamanho de toque confortável (44px), rótulo, dica e erro.
import { cn } from "cn";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskWhatsapp } from "@/lib/panel/whatsapp";

export const touchInput = "h-11 rounded-xl px-3 text-base md:text-base";

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
      </Label>
      {children}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Input com rótulo já ligado pelo id. */
export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: Omit<ComponentProps<"input">, "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}) {
  const id = useId();
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      htmlFor={id}
      className={className}
    >
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        className={touchInput}
        {...props}
      />
    </Field>
  );
}

export function PasswordField({
  label = "Senha",
  hint,
  error,
  ...props
}: Omit<ComponentProps<"input">, "id" | "type"> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          className={cn(touchInput, "pr-12")}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground hover:text-foreground"
          aria-label={visible ? "Esconder senha" : "Mostrar senha"}
        >
          {visible ? (
            <EyeOffIcon className="size-5" />
          ) : (
            <EyeIcon className="size-5" />
          )}
        </button>
      </div>
    </Field>
  );
}

/** WhatsApp com máscara brasileira; o servidor normaliza para 55 + DDD + número. */
export function WhatsappField({
  label = "WhatsApp",
  hint,
  error,
  value,
  onValueChange,
  name,
  required,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  value: string;
  onValueChange: (masked: string) => void;
  name?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted-foreground">
          +55
        </span>
        <Input
          id={id}
          name={name}
          required={required}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(11) 99999-8888"
          value={value}
          onChange={(e) => onValueChange(maskWhatsapp(e.target.value))}
          aria-invalid={error ? true : undefined}
          className={cn(touchInput, "pl-12")}
        />
      </div>
    </Field>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
    >
      {message}
    </div>
  );
}
