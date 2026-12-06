import type { Dirent } from "node:fs";
import { promises as fs } from "node:fs";
import { basename, join } from "node:path";
import * as _ from "lodash-es";
import { getErrorMessage } from "~/server/utils/http-error";
import { logger } from "~/server/utils/logger";
import { ASSEMBLED_DIR, DOWNLOADS_DIR, TMP_DIR } from "~/server/utils/paths";

type CachedLayer = { path: string; size: number; mtimeMs: number };

const MB = 1024 ** 2;
const MINUTE_MS = 60_000;

const readPositiveNumber = (name: string, fallback: number) => {
  const value = _.toNumber(process.env[name]);
  return value > 0 ? value : fallback;
};

const MAX_CACHE_BYTES = readPositiveNumber("CACHE_MAX_GB", 5) * 1024 * MB;
const ASSEMBLED_TTL_MS = readPositiveNumber("ASSEMBLED_TTL_MIN", 30) * MINUTE_MS;
// 刚用过的层可能正在下载或等待组装，不参与淘汰，宁可短暂超过上限也不能删掉正在用的文件
const LAYER_GRACE_MS = 60 * MINUTE_MS;
export const CLEANUP_INTERVAL_MS = 60 * MINUTE_MS;

const statOrNull = (path: string) => fs.stat(path).catch(() => null);

// 单个文件删不掉（被占用、权限）不应中断整轮清理
const tryRemove = (path: string) =>
  fs.rm(path, { recursive: true, force: true }).then(
    () => true,
    () => false
  );

// #region Expired
// 组装产物取走后会自行删除；没人来取的 tar 和崩溃遗留的中间目录只能靠过期清理
const sweepExpired = async (dir: string, keep: string[], now: number) => {
  const names = _.without(await fs.readdir(dir).catch(() => [] as string[]), ...keep);
  const removed = await Promise.all(
    names.map(async (name) => {
      const path = join(dir, name);
      const stat = await statOrNull(path);
      return !!stat && now - stat.mtimeMs > ASSEMBLED_TTL_MS && tryRemove(path);
    })
  );
  return _.compact(removed).length;
};
// #endregion

// #region Layers
const listCachedLayers = async (): Promise<CachedLayer[]> => {
  const entries = await fs
    .readdir(DOWNLOADS_DIR, { recursive: true, withFileTypes: true })
    .catch(() => [] as Dirent[]);
  const paths = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".tar")).map((entry) => join(entry.parentPath, entry.name));
  const layers = await Promise.all(
    paths.map(async (path) => {
      const stat = await statOrNull(path);
      return stat && { path, size: stat.size, mtimeMs: stat.mtimeMs };
    })
  );
  return _.compact(layers);
};

// 按最近使用时间从旧到新淘汰，直到总量回到上限以内
const evictLayers = async (now: number) => {
  const layers = await listCachedLayers();
  const evictable = _.sortBy(
    _.filter(layers, ({ mtimeMs }) => now - mtimeMs > LAYER_GRACE_MS),
    "mtimeMs"
  );
  const beforeBytes = _.sumBy(layers, "size");
  let remainingBytes = beforeBytes;
  let evicted = 0;
  for (const layer of evictable) {
    if (remainingBytes <= MAX_CACHE_BYTES) break;
    if (await tryRemove(layer.path)) {
      remainingBytes -= layer.size;
      evicted += 1;
    }
  }
  return { evicted, freedBytes: beforeBytes - remainingBytes, remainingBytes };
};
// #endregion

const runCleanup = async () => {
  const now = Date.now();
  const [assembled, orphans, layers] = await Promise.all([
    sweepExpired(ASSEMBLED_DIR, [], now),
    sweepExpired(TMP_DIR, [basename(ASSEMBLED_DIR)], now),
    evictLayers(now),
  ]);
  if (assembled || orphans || layers.evicted) {
    logger.info("cache cleanup", {
      expiredAssembled: assembled,
      orphanDirs: orphans,
      evictedLayers: layers.evicted,
      freedMB: Math.round(layers.freedBytes / MB),
      cacheMB: Math.round(layers.remainingBytes / MB),
    });
  }
};

// 启动、定时、每次拉取前都会触发：同一时刻只跑一轮，其余调用共用它的结果
let running: Promise<void> | undefined;
export const cleanupCache = () =>
  (running ??= runCleanup()
    .catch((error: unknown) => logger.error("cache cleanup failed", { message: getErrorMessage(error) }))
    .finally(() => {
      running = undefined;
    }));
