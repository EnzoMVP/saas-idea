// Planilha (CSV) dos contatos para remarketing. Mesma porta do admin: quem não é admin recebe 404.
import { findCreditPack } from "@capaki/domain";
import type { NextRequest } from "next/server";
import { assertAdmin } from "@/lib/admin/guard";
import { listLeads } from "@/lib/leads";

const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export async function GET(request: NextRequest) {
  await assertAdmin();
  const pending = request.nextUrl.searchParams.get("filtro") !== "todos";
  const rows = await listLeads(pending);
  const lines = [
    [
      "email",
      "whatsapp",
      "pacote",
      "origem",
      "situacao",
      "emails_enviados",
      "pediu_para_sair",
      "criado_em",
      "atualizado_em",
    ],
    ...rows.map((r) => [
      r.email,
      r.whatsapp,
      r.packKey ? (findCreditPack(r.packKey)?.name ?? r.packKey) : "",
      r.source,
      r.stage,
      String(r.winbackStep),
      r.unsubscribed ? "sim" : "nao",
      r.createdAt.toISOString(),
      r.updatedAt.toISOString(),
    ]),
  ].map((l) => l.map(cell).join(","));
  // BOM: o Excel abre os acentos certo.
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="contatos-${pending ? "sem-assinatura" : "todos"}.csv"`,
      "cache-control": "no-store",
    },
  });
}
