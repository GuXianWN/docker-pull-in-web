import axios from "axios";
import { logger } from "~/server/utils/logger";

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return "request failed";
};

export const getErrorStatusCode = (error: unknown, fallback = 500): number => {
  if (axios.isAxiosError(error)) {
    return error.response?.status ?? fallback;
  }
  return fallback;
};

export const toHttpError = (label: string, context: object, error: unknown) => {
  const message = getErrorMessage(error);
  logger.error(label, { ...context, message });
  return isError(error) ? error : createError({ statusCode: getErrorStatusCode(error), message });
};
