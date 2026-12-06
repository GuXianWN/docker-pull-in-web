import axiosInstance from "~/server/config/axios";
import { toHttpError } from "~/server/utils/http-error";
import { parseImageName } from "~/server/utils/image-name";
import { logger } from "~/server/utils/logger";
import { AUTH_URL } from "~/server/utils/registry";
import type { TokenResponse } from "~/types/docker";

const DEFAULT_IMAGE_NAME = "nginx";

export default defineEventHandler(async (event): Promise<TokenResponse> => {
  const query = getQuery<{ imageName?: string }>(event);
  const imageName = parseImageName(query.imageName || DEFAULT_IMAGE_NAME);

  logger.info("token request", { imageName });

  return axiosInstance
    .get<TokenResponse>(AUTH_URL, {
      params: { service: "registry.docker.io", scope: `repository:${imageName}:pull` },
    })
    .then(({ data }) => {
      logger.info("token success", { imageName });
      return { token: data.token };
    })
    .catch((error: unknown) => {
      throw toHttpError("token failed", { imageName }, error);
    });
});
