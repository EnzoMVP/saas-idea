// Registro de tarefas. Cada tarefa vive no próprio arquivo (um dono por arquivo) e entra nesta lista.
import type { JobName } from "@capaki/queue";
import type { JobDefinition } from "../define";
import { cleanupJob } from "./cleanup";
import { coverArtJob } from "./cover-art";
import { customerUploadJob } from "./customer-upload";
import { deleteClosedStoresJob } from "./delete-closed-stores";
import { errorDigestJob } from "./error-digest";
import { expireOrdersJob } from "./expire-orders";
import { importZipJob } from "./import-zip";
import { notifySellerJob } from "./notify-seller";
import { orderItemThumbnailJob } from "./order-item-thumbnail";
import { orderPurgeFilesJob } from "./order-purge-files";
import { orderRenderPdfJob } from "./order-render-pdf";
import { ownerAlertsJob } from "./owner-alerts";
import { subscriptionsJob } from "./subscriptions";
import { trialsJob } from "./trials";
import { winbackJob } from "./winback";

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
  // assinatura mensal: conciliação com o Mercado Pago (§5.5)
  subscriptionsJob,
  // reconquista de quem deixou o contato e não assinou (§5.4.3)
  winbackJob,
  // mês grátis por convite (§5.4.4)
  trialsJob,
  ownerAlertsJob,
  errorDigestJob,
  // conta encerrada (§7)
  deleteClosedStoresJob,
];
