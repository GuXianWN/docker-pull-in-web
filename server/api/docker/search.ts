import * as _ from "lodash-es";
import axiosInstance from "~/server/config/axios";
import { toHttpError } from "~/server/utils/http-error";
import { logger } from "~/server/utils/logger";
import { parsePagination } from "~/server/utils/pagination";
import { HUB_URL } from "~/server/utils/registry";
import type { DockerSearchResponse, DockerSearchResult, Paged } from "~/types/docker";

type QueryParams = { query?: string; page?: string; pageSize?: string };
type HubSearchResult = Omit<DockerSearchResult, "fullName"> & { repo_name?: string };

const toSearchResult = (item: HubSearchResult): DockerSearchResult => ({
  name: item.name,
  namespace: item.namespace,
  fullName: item.repo_name || `${item.namespace}/${item.name}`,
  description: item.description || "",
  is_official: item.is_official || false,
  star_count: item.star_count || 0,
  pull_count: item.pull_count || 0,
});

export default defineEventHandler(async (event): Promise<DockerSearchResponse> => {
  const query = getQuery<QueryParams>(event);
  const keyword = _.trim(query.query);
  if (!keyword) {
    return { count: 0, results: [] };
  }

  const { page, pageSize } = parsePagination(query);
  logger.info("search request", { query: keyword, page, pageSize });

  return axiosInstance
    .get<Paged<HubSearchResult>>(`${HUB_URL}/search/repositories/`, {
      params: { query: keyword, page, page_size: pageSize },
    })
    .then(({ data }) => {
      const results = _.orderBy(data.results.map(toSearchResult), "pull_count", "desc");
      return { count: data.count ?? results.length, results };
    })
    .catch((error: unknown) => {
      throw toHttpError("search failed", { query: keyword, page, pageSize }, error);
    });
});
