"use client";
import { Search, X } from "lucide-react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { MAX_SEARCH_LENGTH } from "@/lib/storefront/search";
import { cn } from "@/lib/utils";

/** Campo de busca da loja (GET `?q=`); "x" limpa e volta para `action` sem a busca. */
export function StoreSearch({
  action,
  defaultValue,
  placeholder,
  label,
  scroll = true,
  className,
}: {
  action: string;
  defaultValue: string | null;
  placeholder: string;
  label: string;
  scroll?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Form
      action={action}
      scroll={scroll}
      role="search"
      className={cn("relative", className)}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={input}
        key={defaultValue ?? ""}
        type="search"
        name="q"
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        aria-label={label}
        maxLength={MAX_SEARCH_LENGTH}
        enterKeyHint="search"
        autoComplete="off"
        className="h-12 w-full rounded-full bg-background pr-12 pl-11 text-base shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_-12px_rgba(0,0,0,.18)] ring-1 ring-foreground/10 outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/60 [&::-webkit-search-cancel-button]:hidden"
      />
      {defaultValue && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => {
            if (input.current) input.current.value = "";
            router.replace(action, { scroll });
          }}
          className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted active:scale-95"
        >
          <X className="size-4" />
        </button>
      )}
    </Form>
  );
}
