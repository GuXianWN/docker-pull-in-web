import { mkdirSync } from "node:fs";
import type { H3Event } from "h3";
import * as _ from "lodash-es";
import { getErrorMessage } from "~/server/utils/http-error";
import { cleanupCache } from "~/server/utils/cache-cleaner";
import { parseImageName } from "~/server/utils/image-name";
import {
  CONCURRENT_DOWNLOADS,
  createLayerDownloader,
  describeFailures,
  parseLayers,
  runDownloadQueue,
} from "~/server/utils/layer-downloader";
import { logger } from "~/server/utils/logger";
import { getImageDir } from "~/server/utils/paths";
import { initSse, writeSseData } from "~/server/utils/sse";
import type { DownloadSummary, LayerDownloadProgress } from "~/types/docker";

type QueryParams = { imageName?: string; token?: string; layers?: string };

const parsePullQuery = (event: H3Event) => {
  const query = getQuery<QueryParams>(event);
  if (!query.token) {
    throw createError({ statusCode: 401, message: "未提供token" });
  }
  return {
    imageName: parseImageName(query.imageName),
    token: query.token,
    layers: parseLayers(query.layers),
  };
};

export default defineEventHandler(async (event) => {
  // 先校验参数：SSE 响应头一旦发出，就无法再返回 4xx
  const { imageName, token, layers } = parsePullQuery(event);
  const res = initSse(event);

  logger.info("pull start", { imageName, layers: layers.length, concurrency: CONCURRENT_DOWNLOADS });

  const sendProgress = (progress: LayerDownloadProgress) => writeSseData(res, progress);
  const sendError = (message: string, details?: string[]) => {
    writeSseData(res, { error: message, details });
    res.end();
  };

  try {
    await cleanupCache();
    mkdirSync(getImageDir(imageName), { recursive: true });
    const results = await runDownloadQueue(layers, createLayerDownloader(imageName, token, sendProgress));
    const failures = _.filter(results, "error");
    if (!_.isEmpty(failures)) {
      logger.error("pull failed layers", { imageName, failed: failures.length });
      const { message, details } = describeFailures(failures);
      return sendError(message, details);
    }

    const skipped = _.filter(results, "skipped").length;
    const summary: DownloadSummary = { total: results.length, skipped, downloaded: results.length - skipped };
    writeSseData(res, { summary });
    res.end();
    logger.info("pull complete", { imageName, ...summary });
  } catch (error: unknown) {
    logger.error("pull failed", { imageName, message: getErrorMessage(error) });
    sendError(getErrorMessage(error));
  }
});
