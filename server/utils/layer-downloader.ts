import { createWriteStream, existsSync, promises as fs, statSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import * as _ from "lodash-es";
import axiosInstance from "~/server/config/axios";
import { getErrorMessage } from "~/server/utils/http-error";
import { parseDigest } from "~/server/utils/image-name";
import { getLayerFilePath } from "~/server/utils/paths";
import { REGISTRY_URL, bearer } from "~/server/utils/registry";
import type { DockerLayer, LayerDownloadProgress } from "~/types/docker";

type LayerDownloadResult = {
  digest: string;
  error?: string;
  skipped?: boolean;
};

export const CONCURRENT_DOWNLOADS = 3;
const TIMEOUT = "timeout";
const LAYER_TIMEOUT_MS = Math.max(1000, _.toInteger(process.env.PULL_LAYER_TIMEOUT_MS) || 600_000);

// #region Parse
export const parseLayers = (raw = ""): DockerLayer[] => {
  const layers = _.attempt(() => JSON.parse(raw));
  if (!Array.isArray(layers) || !layers.every((layer) => _.isFinite(layer?.size))) {
    throw createError({ statusCode: 400, message: "无效的层信息" });
  }
  layers.forEach(({ digest }) => parseDigest(digest));
  return layers;
};
// #endregion

// #region Download
const isLayerCached = (filePath: string, layer: DockerLayer) =>
  existsSync(filePath) && statSync(filePath).size === layer.size;

export const runDownloadQueue = async (
  layers: DockerLayer[],
  worker: (layer: DockerLayer) => Promise<LayerDownloadResult>
): Promise<LayerDownloadResult[]> => {
  const queue = [...layers];
  const results: LayerDownloadResult[] = [];
  const runWorker = async () => {
    for (let layer = queue.shift(); layer; layer = queue.shift()) {
      results.push(await worker(layer));
    }
  };
  await Promise.all(_.times(Math.min(CONCURRENT_DOWNLOADS, layers.length), runWorker));
  return results;
};

export const createLayerDownloader = (
  imageName: string,
  token: string,
  sendProgress: (progress: LayerDownloadProgress) => void
) => {
  return async (layer: DockerLayer): Promise<LayerDownloadResult> => {
    const filePath = getLayerFilePath(imageName, layer.digest);
    const report = (downloadedSize: number, totalSize = layer.size) =>
      sendProgress({
        layerDigest: layer.digest,
        downloadedSize,
        totalSize,
        percentage: Math.round((downloadedSize / totalSize) * 100),
      });

    if (isLayerCached(filePath, layer)) {
      // 刷新修改时间，让缓存清理按「最近使用」而不是「最早下载」来淘汰
      await fs.utimes(filePath, new Date(), new Date()).catch(_.noop);
      report(layer.size);
      return { digest: layer.digest, skipped: true };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LAYER_TIMEOUT_MS);
    try {
      const response = await axiosInstance.get(`${REGISTRY_URL}/${imageName}/blobs/${layer.digest}`, {
        headers: bearer(token),
        responseType: "stream",
        signal: controller.signal,
      });
      const totalSize = Number(response.headers["content-length"]) || layer.size;
      let downloadedSize = 0;
      response.data.on("data", (chunk: Buffer) => {
        downloadedSize += chunk.length;
        report(downloadedSize, totalSize);
      });
      await pipeline(response.data, createWriteStream(filePath), { signal: controller.signal });
      return { digest: layer.digest, skipped: false };
    } catch (error: unknown) {
      return { digest: layer.digest, error: controller.signal.aborted ? TIMEOUT : getErrorMessage(error) };
    } finally {
      clearTimeout(timer);
    }
  };
};
// #endregion

// 超时与其他失败并存时只报超时：它是用户唯一可通过「重试」解决的原因
export const describeFailures = (failures: LayerDownloadResult[]) => {
  const timedOut = _.filter(failures, { error: TIMEOUT });
  const hasTimeout = !_.isEmpty(timedOut);
  const targets = hasTimeout ? timedOut : failures;
  return {
    message: `部分层下载${hasTimeout ? "超时" : "失败"}（${targets.length} 个），请重试`,
    details: _.map(targets, "digest"),
  };
};
