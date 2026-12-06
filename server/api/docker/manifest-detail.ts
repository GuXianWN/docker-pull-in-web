import axiosInstance from "~/server/config/axios";
import { toHttpError } from "~/server/utils/http-error";
import { parseImageName, parseReference } from "~/server/utils/image-name";
import { logger } from "~/server/utils/logger";
import { REGISTRY_URL, bearer } from "~/server/utils/registry";
import type { ManifestDetailResponse } from "~/types/docker";

type QueryParams = { imageName?: string; digest?: string; token?: string; mediaType?: string };

export default defineEventHandler(async (event): Promise<ManifestDetailResponse> => {
  const query = getQuery<QueryParams>(event);
  const imageName = parseImageName(query.imageName);
  const digest = parseReference(query.digest);

  logger.info("manifest detail request", { imageName, digest });

  return axiosInstance
    .get<ManifestDetailResponse>(`${REGISTRY_URL}/${imageName}/manifests/${digest}`, {
      headers: { ...bearer(query.token ?? ""), Accept: query.mediaType },
    })
    .then(({ data }) => {
      logger.info("manifest detail success", { imageName, digest, layers: data.layers.length });
      return data;
    })
    .catch((error: unknown) => {
      throw toHttpError("manifest detail failed", { imageName, digest }, error);
    });
});
