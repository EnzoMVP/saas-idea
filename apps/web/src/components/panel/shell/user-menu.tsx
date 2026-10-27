"use client";
import {
  ChevronDownIcon,
  ExternalLinkIcon,
  LogOutIcon,
  SettingsIcon,
  UserCogIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth/client";
import { initials } from "@/lib/panel/initials";

export function UserMenu({
  storeName,
  storeSlug,
  email,
  avatarUrl,
  compact = false,
}: {
  storeName: string;
  storeSlug: string | null;
  email: string;
  avatarUrl: string | null;
  compact?: boolean;
}) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.replace("/entrar");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex min-w-0 items-center gap-2 rounded-xl p-1 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label="Menu da conta"
      >
        <Avatar className="size-9">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-primary/15 font-semibold text-primary">
            {initials(storeName)}
          </AvatarFallback>
        </Avatar>
        {compact ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {storeName}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {email}
              </span>
            </span>
            <ChevronDownIcon className="size-4 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {storeSlug ? (
          <DropdownMenuItem
            render={
              <a href={`/${storeSlug}`} target="_blank" rel="noreferrer" />
            }
          >
            <ExternalLinkIcon />
            Ver minha loja
          </DropdownMenuItem>
        ) : null}
        {storeSlug ? (
          <DropdownMenuItem render={<Link href="/painel/loja" />}>
            <SettingsIcon />
            Configurar loja
          </DropdownMenuItem>
        ) : null}
        {storeSlug ? (
          <DropdownMenuItem render={<Link href="/painel/conta" />}>
            <UserCogIcon />
            Conta e dados
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} variant="destructive">
          <LogOutIcon />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
