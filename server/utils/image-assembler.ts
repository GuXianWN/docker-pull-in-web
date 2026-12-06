import { promises as fs } from "node:fs";
import { join } from "node:path";
import * as tar from "tar";
import axiosInstance from "~/server/config/axios";
import { getLayerFilePath } from "~/server/utils/paths";
import { REGISTRY_URL, bearer } from "~/server/utils/registry";
import type { AssembleManifest, DockerLayer } from "~/types/docker";

type LayerJson = {
  id: string;
  parent?: string;
  created: string;
  container_config: { Cmd: string[] };
  architecture: string;
  os: string;
};

type BuildImageTarOptions = {
  imageName: string;
  tag: string;
  repoTagName: string;
  token: string;
  manifest: AssembleManifest;
  tmpDir: string;
  tarPath: string;
};

const TAR_OPTIONS = {
  preservePaths: true,
  follow: true,
  noPax: true,
  noMtime: true,
  gzip: false,
} as const;

const stripSha256 = (digest: string) => digest.replace("sha256:", "");

const writeJson = (path: string, data: unknown) => fs.writeFile(path, JSON.stringify(data, null, 2));

// config 必须原样落盘：文件名和镜像 ID 都取自它的 sha256，重新序列化会让 ID 与仓库不一致
const fetchConfigBlob = (imageName: string, token: string, digest: string) =>
  axiosInstance
    .get<Buffer>(`${REGISTRY_URL}/${imageName}/blobs/${digest}`, {
      headers: bearer(token),
      responseType: "arraybuffer",
    })
    .then(({ data }) => data);

const writeLayerDir = async (
  tmpDir: string,
  imageName: string,
  manifest: AssembleManifest,
  layer: DockerLayer,
  index: number
) => {
  const layerId = stripSha256(layer.digest);
  const parent = manifest.layers[index - 1];
  const layerDir = join(tmpDir, layerId);
  const layerJson: LayerJson = {
    id: layerId,
    parent: parent && stripSha256(parent.digest),
    created: new Date().toISOString(),
    container_config: { Cmd: ["baselayer"] },
    architecture: manifest.platform.architecture,
    os: manifest.platform.os,
  };

  await fs.mkdir(layerDir, { recursive: true });
  await Promise.all([
    fs.writeFile(join(layerDir, "VERSION"), "1.0"),
    writeJson(join(layerDir, "json"), layerJson),
    fs.copyFile(getLayerFilePath(imageName, layer.digest), join(layerDir, "layer.tar")),
  ]);
};

const writeMetadata = (
  tmpDir: string,
  manifest: AssembleManifest,
  repoTagName: string,
  tag: string,
  config: Buffer
) => {
  const configFileName = stripSha256(manifest.config.digest);
  const dockerManifest = [
    {
      Config: `${configFileName}.json`,
      RepoTags: [`${repoTagName}:${tag}`],
      Layers: manifest.layers.map(({ digest }) => `${stripSha256(digest)}/layer.tar`),
    },
  ];
  return Promise.all([
    writeJson(join(tmpDir, "manifest.json"), dockerManifest),
    fs.writeFile(join(tmpDir, `${configFileName}.json`), config),
    writeJson(join(tmpDir, "repositories"), { [repoTagName]: { [tag]: configFileName } }),
  ]);
};

// 层按顺序处理：同一镜像可能重复引用同一层，并发会写同一目录
export const buildImageTar = async (options: BuildImageTarOptions) => {
  const { imageName, tag, repoTagName, token, manifest, tmpDir, tarPath } = options;
  const config = await fetchConfigBlob(imageName, token, manifest.config.digest);
  for (const [index, layer] of manifest.layers.entries()) {
    await writeLayerDir(tmpDir, imageName, manifest, layer, index);
  }
  await writeMetadata(tmpDir, manifest, repoTagName, tag, config);
  await tar.create({ cwd: tmpDir, file: tarPath, ...TAR_OPTIONS }, ["."]);
};
