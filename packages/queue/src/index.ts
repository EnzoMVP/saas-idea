// Fila de tarefas (pg-boss sobre o mesmo Postgres). O web só enfileira; o apps/worker executa.
// Contrato: cada tarefa tem nome fixo + tipo do payload aqui. Novas tarefas entram em JobPayloads.

import { PgBoss, type SendOptions } from "pg-boss";

export interface JobPayloads {
  /** Processa uma capa enviada (original já no armazenamento): sRGB, dimensões, web/thumb, designs. */
  "cover-art.process": { storeId: string; coverArtId: string };
  /** Descompacta um .zip enviado pelo celular e cria/processa as capas do lote. */
  "import.zip": { storeId: string; importBatchId: string };
  /** Processa imagem enviada pela cliente ("faça você mesmo"). */
  "customer-upload.process": { storeId: string; uploadId: string };
  /** Gera o PDF do pedido (na aprovação ou após correção). */
  "order.render-pdf": { storeId: string; orderId: string };
  /** Gera a miniatura leve de um item de pedido. */
  "order-item.thumbnail": { storeId: string; orderItemId: string };
  /** Apaga arquivos pesados de um pedido entregue/encerrado. */
  "order.purge-files": { storeId: string; orderId: string };
  /** Notifica a vendedora (push + e-mail). */
  "notify.seller": {
    storeId: string;
    kind:
      | "order_new"
      | "order_held"
      | "low_balance"
      | "order_expiring"
      | "subscription_paid"
      | "subscription_failed";
    orderId?: string;
    /** Cobrança da assinatura (avisos subscription_*). */
    paymentId?: string;
  };
  /** Varredura periódica: expira pedidos pendentes há 7 dias. */
  "cron.expire-orders": Record<string, never>;
  /** Varredura periódica: apaga uploads de rascunho vencidos, redirecionamentos de slug vencidos etc. */
  "cron.cleanup": Record<string, never>;
  /** Varredura diária: apaga as lojas encerradas há mais de 30 dias (banco, arquivos e usuária). */
  "cron.delete-closed-stores": Record<string, never>;
  /** A cada 30 min: confere assinaturas com o Mercado Pago (webhook perdido, valor a atualizar) (§5.5). */
  "cron.subscriptions": Record<string, never>;
  /** A cada 15 min: e-mails de reconquista de quem deixou o contato e não assinou (§5.4.3). */
  "cron.winback": Record<string, never>;
  /** A cada 10 min: e-mail ao dono (ADMIN_EMAILS) de assinatura nova, cancelamento e cobrança recusada (§9). */
  "cron.owner-alerts": Record<string, never>;
  "cron.error-digest": Record<string, never>;
  /** De hora em hora: lembretes e fim do mês grátis por convite (§5.4.4). */
  "cron.trials": Record<string, never>;
}

export type JobName = keyof JobPayloads;

export const JOB_NAMES = [
  "cover-art.process",
  "import.zip",
  "customer-upload.process",
  "order.render-pdf",
  "order-item.thumbnail",
  "order.purge-files",
  "notify.seller",
  "cron.expire-orders",
  "cron.cleanup",
  "cron.delete-closed-stores",
  "cron.subscriptions",
  "cron.winback",
  "cron.owner-alerts",
  "cron.error-digest",
  "cron.trials",
] as const satisfies readonly JobName[];

let boss: PgBoss | undefined;
let starting: Promise<PgBoss> | undefined;

/** Instância compartilhada (conexão de sistema: pg-boss usa o próprio schema `pgboss`). */
export function getBoss(): Promise<PgBoss> {
  if (boss) return Promise.resolve(boss);
  starting ??= (async () => {
    const instance = new PgBoss(
      process.env.DATABASE_URL ?? "postgres://app:app@localhost:5432/app",
    );
    instance.on("error", (err) => console.error("[pg-boss]", err));
    await instance.start();
    for (const name of JOB_NAMES) await instance.createQueue(name);
    boss = instance;
    return instance;
  })();
  return starting;
}

export async function enqueue<N extends JobName>(
  name: N,
  data: JobPayloads[N],
  options?: SendOptions,
): Promise<string | null> {
  return (await getBoss()).send(name, data, options);
}

export type { PgBoss };
