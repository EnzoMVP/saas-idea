import { findCreditPack } from "@capaki/domain";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/admin/format";
import { assertAdmin } from "@/lib/admin/guard";
import { listLeads } from "@/lib/leads";
import { formatWhatsapp } from "@/lib/panel/whatsapp";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contatos" };

/** Quem deixou e-mail e WhatsApp ao escolher um pacote (§5.4.1): base do remarketing. */
export default async function AdminLeadsPage({
  searchParams,
}: PageProps<"/admin/contatos">) {
  await assertAdmin();
  const pending = (await searchParams).filtro !== "todos";
  const rows = await listLeads(pending);
  const filters = [
    { key: "pendentes", label: "Sem conta ainda", active: pending },
    { key: "todos", label: "Todos", active: !pending },
  ];
  return (
    <>
      <PageHeader
        title="Contatos"
        description="E-mail e WhatsApp de quem tocou em “Criar minha loja” ou num pacote. “Sem conta ainda” é quem parou antes de criar a conta: o público do remarketing."
      >
        <a
          href={`/admin/contatos/planilha?filtro=${pending ? "pendentes" : "todos"}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium text-background"
        >
          <Download className="size-4" aria-hidden="true" />
          Baixar planilha
        </a>
      </PageHeader>
      <div className="flex gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={`/admin/contatos?filtro=${f.key}`}
            className={cn(
              "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium",
              f.active
                ? "bg-foreground text-background"
                : "bg-background ring-1 ring-foreground/10",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState>Nenhum contato por aqui ainda.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                <TableHead>WhatsApp</TableHead>
                <TableHead>Pacote</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Conta</TableHead>
                <TableHead>Último contato</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.email}>
                  <TableCell className="font-medium">{r.email}</TableCell>
                  <TableCell>
                    <a
                      href={`https://wa.me/${r.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {formatWhatsapp(r.whatsapp)}
                    </a>
                  </TableCell>
                  <TableCell>
                    {r.packKey
                      ? (findCreditPack(r.packKey)?.name ?? r.packKey)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {r.source === "pacote"
                      ? "Pacote"
                      : r.source === "loja-demo"
                        ? "Loja demo"
                        : "Criar minha loja"}
                  </TableCell>
                  <TableCell>
                    {r.converted ? "Criou conta" : "Ainda não"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(r.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
