import * as _ from "lodash-es";

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 25;

type PageQuery = { page?: string; pageSize?: string };

export const parsePagination = ({ page, pageSize }: PageQuery) => ({
  page: Math.max(1, _.toInteger(page)),
  pageSize: _.clamp(_.toInteger(pageSize) || DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
});
