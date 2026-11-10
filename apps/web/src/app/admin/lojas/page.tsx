import { ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  PageHeader,
  StoreStatusBadge,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatInt } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { listStores } from "@/lib/admin/queries";
import { normalizeSearch } from "@/lib/admin/validation";

export const metadata: Metadata = { title: "Lojas" };

export default async function AdminStoresPage({
  searchParams,
}: PageProps<"/admin/lojas">) {
  await assertAdmin();
  const q = normalizeSearch((await searchParams).q);
  const stores = await listStores(q);

  return (
    <>
      <PageHeader
        title="Lojas"
        description={
          q
            ? `${formatInt(stores.length)} resultado(s) para “${q}”`
            : `${formatInt(stores.length)} loja(s), mais recentes primeiro`
        }
      >
        <form
          aria-label="Buscar lojas"
          action="/admin/lojas"
          className="flex w-full gap-2 sm:w-80"
        >
          <label htmlFor="busca-lojas" className="sr-only">
            Buscar por nome, link ou e-mail
          </label>
          <Input
            id="busca-lojas"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Nome, link ou e-mail"
            className="h-9"
          />
          <Button type="submit" size="lg" variant="outline" aria-label="Buscar">
            <Search aria-hidden="true" />
          </Button>
        </form>
      </PageHeader>

      {stores.length === 0 ? (
        <EmptyState>Nenhuma loja encontrada.</EmptyState>
      ) : (
        <>
          {/* Celular: cartões */}
          <ul className="flex flex-col gap-2 md:hidden" aria-label="Lojas">
            {stores.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/lojas/${s.id}`}
                  className="flex items-center gap-3 rounded-xl border bg-card p-4 active:bg-muted"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{s.name}</span>
                      <StoreStatusBadge
                        status={s.status}
                        closedAt={s.closedAt}
                      />
                    </div>
                    <span className="truncate text-xs text-muted-foreground">
                      /{s.slug}
                      {s.ownerEmail ? ` · ${s.ownerEmail}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <strong className="text-foreground">{s.available}</strong>{" "}
                      disponíveis
                      {s.reserved > 0 ? ` (+${s.reserved} reservados)` : ""} ·{" "}
                      {s.ordersThisMonth} pedido(s) no mês
                    </span>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>

          {/* Computador: tabela */}
          <div className="hidden rounded-xl border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Loja</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead className="text-right">Disponível</TableHead>
                  <TableHead className="text-right">Reservado</TableHead>
                  <TableHead className="text-right">Pedidos no mês</TableHead>
                  <TableHead>Última atividade</TableHead>
                  <TableHead className="pr-4">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stores.map((s) => (
                  <TableRow key={s.id} data-store-slug={s.slug}>
                    <TableCell className="pl-4">
                      <Link
                        href={`/admin/lojas/${s.id}`}
                        className="flex flex-col font-medium hover:underline"
                      >
                        {s.name}
                        <span className="text-xs font-normal text-muted-foreground">
                          /{s.slug}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {s.ownerEmail ?? "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.available}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.reserved}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.ordersThisMonth}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(s.lastActivityAt)}
                    </TableCell>
                    <TableCell className="pr-4">
                      <StoreStatusBadge
                        status={s.status}
                        closedAt={s.closedAt}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </>
  );
}
