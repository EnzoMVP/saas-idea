// Registro de tarefas. Cada tarefa vive no próprio arquivo (um dono por arquivo) e entra nesta lista.
import type { JobName } from "@capaki/queue";
import type { JobDefinition } from "../define";
import { cleanupJob } from "./cleanup";
import { expireOrdersJob } from "./expire-orders";
import { notifySellerJob } from "./notify-seller";
import { orderItemThumbnailJob } from "./order-item-thumbnail";
import { orderPurgeFilesJob } from "./order-purge-files";
import { orderRenderPdfJob } from "./order-render-pdf";

export const jobs: JobDefinition<JobName>[] = [];

// Pedidos, créditos e notificações (módulo de pedidos).
jobs.push(
  orderRenderPdfJob,
  orderItemThumbnailJob,
  orderPurgeFilesJob,
  notifySellerJob,
  expireOrdersJob,
  cleanupJob,
);
