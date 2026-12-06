import * as _ from "lodash-es";

const NAME_PART = "[a-z0-9]+(?:[._-][a-z0-9]+)*";
const IMAGE_NAME_PATTERN = new RegExp(`^${NAME_PART}(?:/${NAME_PART})*$`);
const TAG_PATTERN = /^\w[\w.-]{0,127}$/;
const DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/;

export const normalizeImageName = (rawName: string): string => {
  const name = _.trim(rawName);
  return !name || name.includes("/") ? name : `library/${name}`;
};

export const isImageName = (name: string) => IMAGE_NAME_PATTERN.test(name);

const assertMatch = (pattern: RegExp, value: string, label: string): string => {
  if (!pattern.test(value)) {
    throw createError({ statusCode: 400, message: `无效的${label}` });
  }
  return value;
};

export const parseImageName = (rawName = "") =>
  assertMatch(IMAGE_NAME_PATTERN, normalizeImageName(rawName), "镜像名称");

export const parseTag = (tag = "") => assertMatch(TAG_PATTERN, _.trim(tag), "标签");

export const parseDigest = (digest = "") => assertMatch(DIGEST_PATTERN, digest, "摘要");

// 单 manifest 镜像没有 digest 可用，detail 请求会直接带 tag
export const parseReference = (reference = "") =>
  DIGEST_PATTERN.test(reference) ? reference : parseTag(reference);

export const getSafeFileBaseName = (rawName: string): string => _.trim(rawName).replaceAll("/", "_");
