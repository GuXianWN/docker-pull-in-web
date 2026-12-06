import axiosInstance from "~/server/config/axios";
import { toHttpError } from "~/server/utils/http-error";
import { parseImageName, parseTag } from "~/server/utils/image-name";
import { logger } from "~/server/utils/logger";
import { REGISTRY_URL, bearer } from "~/server/utils/registry";
import type { ManifestResponse } from "~/types/docker";

type QueryParams = { imageName?: string; tag?: string; token?: string };
type SingleManifest = Pick<ManifestResponse, "mediaType" | "schemaVersion">;

const MANIFEST_LIST_ACCEPT = [
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.index.v1+json",
].join(",");

// 单 manifest 镜像没有平台列表，包装成只含一个未知平台的清单，前端流程不用区分
const normalizeManifest = (tag: string, result: ManifestResponse | SingleManifest): ManifestResponse =>
  "manifests" in result && Array.isArray(result.manifests)
    ? result
    : {
        manifests: [
          {
            digest: tag,
            mediaType: result.mediaType,
            platform: { architecture: "unknown", os: "unknown" },
            size: 0,
          },
        ],
        mediaType: result.mediaType,
        schemaVersion: result.schemaVersion ?? 2,
      };

export default defineEventHandler(async (event): Promise<ManifestResponse> => {
  const query = getQuery<QueryParams>(event);
  const imageName = parseImageName(query.imageName);
  const tag = parseTag(query.tag);

  logger.info("manifest request", { imageName, tag });

  return axiosInstance
    .get<ManifestResponse | SingleManifest>(`${REGISTRY_URL}/${imageName}/manifests/${tag}`, {
      headers: { ...bearer(query.token ?? ""), Accept: MANIFEST_LIST_ACCEPT },
    })
    .then(({ data }) => {
      if (data.schemaVersion === 1) {
        throw createError({ statusCode: 422, message: "该镜像使用已废弃的 Schema 1 清单，暂不支持拉取" });
      }
      const manifest = normalizeManifest(tag, data);
      logger.info("manifest success", { imageName, tag, count: manifest.manifests.length });
      return manifest;
    })
    .catch((error: unknown) => {
      throw toHttpError("manifest failed", { imageName, tag }, error);
    });
});
