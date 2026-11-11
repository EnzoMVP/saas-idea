// Registro de tarefas. Cada tarefa vive no próprio arquivo (um dono por arquivo) e entra nesta lista.
import type { JobName } from "@capaki/queue";
import type { JobDefinition } from "../define";
import { autoRenewJob } from "./auto-renew";
import { cleanupJob } from "./cleanup";
import { coverArtJob } from "./cover-art";
import { customerUploadJob } from "./customer-upload";
import { deleteClosedStoresJob } from "./delete-closed-stores";
import { expireOrdersJob } from "./expire-orders";
import { importZipJob } from "./import-zip";
import { notifySellerJob } from "./notify-seller";
import { orderItemThumbnailJob } from "./order-item-thumbnail";
import { orderPurgeFilesJob } from "./order-purge-files";
import { orderRenderPdfJob } from "./order-render-pdf";

export const jobs: JobDefinition<JobName>[] = [
  // capas e upload
  coverArtJob,
  importZipJob,
  customerUploadJob,
  // pedidos, créditos e notificações
  orderRenderPdfJob,
  orderItemThumbnailJob,
  orderPurgeFilesJob,
  notifySellerJob,
  expireOrdersJob,
  cleanupJob,
  // plano mensal: aviso e cobrança da mensalidade (§5.5)
  autoRenewJob,
  // conta encerrada (§7)
  deleteClosedStoresJob,
];
