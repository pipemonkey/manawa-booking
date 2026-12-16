import openNextWorker, {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from "./.open-next/worker.js";
import { pingSupabase } from "./src/lib/heartbeat";

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache };

interface WorkerEnv extends CloudflareEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const worker: ExportedHandler<WorkerEnv> = {
  async fetch(request, env, ctx) {
    return openNextWorker.fetch(request, env, ctx);
  },

  async scheduled(controller, env, ctx) {
    const task = pingSupabase({
      url: env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    })
      .then((res) => {
        console.log(
          `[supabase-heartbeat] cron="${controller.cron}" ok checkedAt=${res.checkedAt}`,
        );
      })
      .catch((err) => {
        console.error(
          `[supabase-heartbeat] cron="${controller.cron}" failed:`,
          err instanceof Error ? err.message : err,
        );
        throw err;
      });

    ctx.waitUntil(task);
    await task;
  },
};

export default worker;
