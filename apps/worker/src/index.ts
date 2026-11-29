import { recordError } from "@capaki/orders";
import { getBoss } from "@capaki/queue";
import { jobs } from "./jobs/index";

const boss = await getBoss();

for (const job of jobs) {
  await boss.work(
    job.name,
    { batchSize: 1, localConcurrency: job.concurrency ?? 1 },
    async ([j]) => {
      if (!j) return;
      const started = Date.now();
      try {
        await job.handler(j.data as never, j.id);
        console.log(
          `[worker] ${job.name} ${j.id} ok em ${Date.now() - started}ms`,
        );
      } catch (err) {
        console.error(`[worker] ${job.name} ${j.id} falhou`, err);
        await recordError({ source: "worker", location: job.name, error: err });
        throw err;
      }
    },
  );
  if (job.cron)
    await boss.schedule(job.name, job.cron, {}, { tz: "America/Sao_Paulo" });
}

console.log(`[worker] ${jobs.length} tarefas registradas`);

const shutdown = async () => {
  await boss.stop({ graceful: true });
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
