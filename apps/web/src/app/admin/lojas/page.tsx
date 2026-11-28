import { cn } from "cn";
import { ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlanSummary, PlanUsageMeter } from "@/components/admin/plan";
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
import { listStorePlans, type StorePlan } from "@/lib/admin/subscriptions";
import { normalizeSearch } from "@/lib/admin/validation";

export const metadata: Metadata = { title: "Lojas" };

const FILTERS = [
  { key: "todas", label: "Todas" },
  { key: "recusada", label: "Cobrança recusada" },
  { key: "pouco-uso", label: "Pouco uso" },
  { key: "limite", label: "Perto do limite" },
  { key: "canceladas", label: "Canceladas" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

function parseFilter(v: string | string[] | undefined): Filter {
  return FILTERS.find((f) => f.key === v)?.key ?? "todas";
}

function matchesFilter(filter: Filter, plan: StorePlan | undefined): boolean {
  switch (filter) {
    case "todas":
      return true;
    case "recusada":
      return plan?.status === "past_due";
    case "pouco-uso":
      return !!plan?.lowUsageAlert;
    case "limite":
      return plan?.status === "active" && plan.usage.level === "high";
    case "canceladas":
      return plan?.status === "cancelled";
  }
}

function filterHref(f: Filter, q: string): string {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (f !== "todas") p.set("f", f);
  const s = p.toString();
  return s ? `/admin/lojas?${s}` : "/admin/lojas";
}

export default async function AdminStoresPage({
  searchParams,
}: PageProps<"/admin/lojas">) {
  await assertAdmin();
  const params = await searchParams;
  const q = normalizeSearch(params.q);
  const filter = parseFilter(params.f);
  const [allStores, plans] = await Promise.all([
    listStores(q),
    listStorePlans(),
  ]);
  const stores = allStores.filter((s) =>
    matchesFilter(filter, plans.get(s.id)),
  );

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
          {filter !== "todas" && (
            <input type="hidden" name="f" value={filter} />
          )}
          <Button type="submit" size="lg" variant="outline" aria-label="Buscar">
            <Search aria-hidden="true" />
          </Button>
        </form>
      </PageHeader>
      <nav
        aria-label="Filtrar lojas"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={filterHref(f.key, q)}
            aria-current={filter === f.key ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm",
              filter === f.key
                ? "border-foreground bg-foreground text-background"
                : "bg-card hover:bg-muted",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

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
                    <span className="text-xs">
                      <PlanSummary plan={plans.get(s.id)} />
                    </span>
                    <PlanUsageMeter plan={plans.get(s.id)} compact />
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
                  <TableHead>Plano</TableHead>
                  <TableHead>Uso (30 dias)</TableHead>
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
                    <TableCell>
                      <PlanSummary plan={plans.get(s.id)} />
                    </TableCell>
                    <TableCell>
                      <PlanUsageMeter plan={plans.get(s.id)} />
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
