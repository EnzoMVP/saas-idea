// Registro de tarefas. Cada tarefa vive no próprio arquivo (um dono por arquivo) e entra nesta lista.
import type { JobName } from "@capaki/queue";
import type { JobDefinition } from "../define";

export const jobs: JobDefinition<JobName>[] = [];
