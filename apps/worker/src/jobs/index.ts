// Registro de tarefas. Cada tarefa vive no próprio arquivo (um dono por arquivo) e entra nesta lista.
import type { JobName } from "@capaki/queue";
import type { JobDefinition } from "../define";
import { coverArtJob } from "./cover-art";
import { customerUploadJob } from "./customer-upload";
import { importZipJob } from "./import-zip";

export const jobs: JobDefinition<JobName>[] = [
  // capas e upload
  coverArtJob,
  importZipJob,
  customerUploadJob,
];
