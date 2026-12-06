import { join } from "node:path";

export const DOWNLOADS_DIR = join(process.cwd(), "downloads");
export const TMP_DIR = join(process.cwd(), "tmp");
export const ASSEMBLED_DIR = join(TMP_DIR, "assembled");

export const getImageDir = (imageName: string) => join(DOWNLOADS_DIR, imageName);

export const getLayerFilePath = (imageName: string, digest: string) =>
  join(getImageDir(imageName), `${digest.replace(":", "_")}.tar`);
