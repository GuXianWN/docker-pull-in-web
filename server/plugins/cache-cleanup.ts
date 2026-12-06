import { CLEANUP_INTERVAL_MS, cleanupCache } from "~/server/utils/cache-cleaner";

export default defineNitroPlugin((nitro) => {
  void cleanupCache();
  const timer = setInterval(cleanupCache, CLEANUP_INTERVAL_MS);
  nitro.hooks.hook("close", () => clearInterval(timer));
});
