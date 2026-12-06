import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { join } from "node:path";
import * as _ from "lodash-es";
import { getErrorMessage } from "~/server/utils/http-error";
import { buildImageTar } from "~/server/utils/image-assembler";
import {
  getSafeFileBaseName,
  parseDigest,
  parseImageName,
  parseTag,
} from "~/server/utils/image-name";
import { logger } from "~/server/utils/logger";
import { ASSEMBLED_DIR, TMP_DIR } from "~/server/utils/paths";
import type { AssembleBody, AssembleResponse } from "~/types/docker";

const parseAssembleBody = (body: Partial<AssembleBody> = {}) => {
  const { manifest } = body;
  const token = _.trim(body.token);
  if (!body.imageName || !body.tag || !token || !manifest?.config || !_.isArray(manifest.layers)) {
    throw createError({ statusCode: 400, message: "缺少必要参数" });
  }
  [manifest.config, ...manifest.layers].forEach(({ digest }) => parseDigest(digest));
  return {
    imageName: parseImageName(body.imageName),
    tag: parseTag(body.tag),
    token,
    manifest,
    repoTagName: _.trim(body.imageName),
    fileBaseName: getSafeFileBaseName(body.imageName),
  };
};

export default defineEventHandler(async (event): Promise<AssembleResponse> => {
  const { imageName, tag, token, manifest, repoTagName, fileBaseName } = parseAssembleBody(
    await readBody<Partial<AssembleBody>>(event)
  );
  const startedAt = Date.now();
  const downloadId = randomUUID();
  const tmpDir = join(TMP_DIR, downloadId);
  const tarPath = join(ASSEMBLED_DIR, `${downloadId}.tar`);
  const metaPath = join(ASSEMBLED_DIR, `${downloadId}.json`);
  const fileName = `${fileBaseName}-${tag}.tar`;

  logger.info("assemble start", { imageName, tag, layers: manifest.layers.length });
  await Promise.all([fs.mkdir(tmpDir, { recursive: true }), fs.mkdir(ASSEMBLED_DIR, { recursive: true })]);

  try {
    await buildImageTar({ imageName, tag, repoTagName, token, manifest, tmpDir, tarPath });
    await fs.writeFile(metaPath, JSON.stringify({ fileName }, null, 2), "utf-8");
    logger.info("assemble complete", { imageName, tag, downloadId, elapsedMs: Date.now() - startedAt });
    return { downloadId, fileName };
  } catch (error: unknown) {
    await Promise.all([tarPath, metaPath].map((path) => fs.rm(path, { force: true })));
    const message = getErrorMessage(error);
    logger.error("assemble failed", { imageName, tag, message, elapsedMs: Date.now() - startedAt });
    throw createError({ statusCode: 500, message });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
