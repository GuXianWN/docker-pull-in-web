import { createReadStream, promises as fs } from "node:fs";
import { join } from "node:path";
import { sendStream } from "h3";
import * as _ from "lodash-es";
import { getErrorMessage } from "~/server/utils/http-error";
import { logger } from "~/server/utils/logger";
import { ASSEMBLED_DIR } from "~/server/utils/paths";
import type { AssembleResponse } from "~/types/docker";

const DOWNLOAD_ID_PATTERN = /^[a-f0-9-]{36}$/i;

export default defineEventHandler(async (event) => {
  const downloadId = _.trim(getQuery<{ downloadId?: string }>(event).downloadId);
  if (!DOWNLOAD_ID_PATTERN.test(downloadId)) {
    throw createError({ statusCode: 400, message: "无效下载ID" });
  }

  const tarPath = join(ASSEMBLED_DIR, `${downloadId}.tar`);
  const metaPath = join(ASSEMBLED_DIR, `${downloadId}.json`);
  const removeFiles = () => Promise.all([tarPath, metaPath].map((path) => fs.rm(path, { force: true })));

  const meta: Pick<AssembleResponse, "fileName"> = await fs
    .readFile(metaPath, "utf-8")
    .then(JSON.parse)
    .catch((error: unknown) => {
      logger.error("download failed", { downloadId, message: getErrorMessage(error) });
      throw createError({ statusCode: 404, message: "文件不存在或已失效" });
    });

  setHeader(event, "Content-Type", "application/x-tar");
  setHeader(event, "Content-Disposition", `attachment; filename="${meta.fileName}"`);

  const tarStream = createReadStream(tarPath);
  tarStream.on("error", (error: unknown) => {
    logger.error("download stream failed", { downloadId, message: getErrorMessage(error) });
  });
  tarStream.on("close", removeFiles);

  return sendStream(event, tarStream);
});
