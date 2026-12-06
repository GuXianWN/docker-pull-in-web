import * as _ from "lodash-es";
import axiosInstance from "~/server/config/axios";
import { getErrorStatusCode, toHttpError } from "~/server/utils/http-error";
import { isImageName, normalizeImageName } from "~/server/utils/image-name";
import { logger } from "~/server/utils/logger";
import { parsePagination } from "~/server/utils/pagination";
import { HUB_URL } from "~/server/utils/registry";
import type { DockerTagResponse, DockerTagResult } from "~/types/docker";

type QueryParams = { imageName?: string; query?: string; pageSize?: string; page?: string };

const EMPTY_PAGE: DockerTagResponse = { count: 0, results: [] };

// 精确命中搜索词的排最前，其次 latest，其余按版本号从新到旧
const compareTags = (keyword: string) => (a: DockerTagResult, b: DockerTagResult) => {
  const priority = (name: string) => (name === keyword ? 0 : name === "latest" ? 1 : 2);
  return priority(a.name) - priority(b.name) || b.name.localeCompare(a.name, undefined, { numeric: true });
};

export default defineEventHandler(async (event): Promise<DockerTagResponse> => {
  const query = getQuery<QueryParams>(event);
  const imageName = normalizeImageName(query.imageName ?? "");
  if (!isImageName(imageName)) {
    return EMPTY_PAGE;
  }

  const { page, pageSize } = parsePagination(query);
  const keyword = _.trim(query.query);
  logger.info("tags request", { imageName, page, pageSize });

  return axiosInstance
    .get<DockerTagResponse>(`${HUB_URL}/repositories/${imageName}/tags`, {
      params: { page, page_size: pageSize, name: keyword || undefined },
    })
    .then(({ data }) => {
      const results = data.results.map((item) => _.pick(item, ["name", "last_updated"])).sort(compareTags(keyword));
      return { count: data.count ?? results.length, results };
    })
    .catch((error: unknown) => {
      if (getErrorStatusCode(error) === 404) return EMPTY_PAGE;
      throw toHttpError("tags failed", { imageName, page, pageSize }, error);
    });
});
