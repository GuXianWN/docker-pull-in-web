import type {
  AssembleBody,
  AssembleResponse,
  DockerLayer,
  ManifestEntry,
  DownloadSummary,
  LayerDownloadProgress,
  ManifestDetailResponse,
  ManifestResponse,
  TokenResponse,
} from "~/types/docker";

type PullMessage = LayerDownloadProgress | { summary: DownloadSummary } | { error: string };

const API = "/api/docker";

export const fetchToken = (imageName: string) =>
  $fetch<TokenResponse>(`${API}/token`, { params: { imageName } }).then(({ token }) => token);

export const fetchManifests = (imageName: string, tag: string, token: string) =>
  $fetch<ManifestResponse>(`${API}/manifest`, { params: { imageName, tag, token } });

export const fetchManifestDetail = (imageName: string, { digest, mediaType }: ManifestEntry, token: string) =>
  $fetch<ManifestDetailResponse>(`${API}/manifest-detail`, {
    params: { imageName, digest, token, mediaType },
  });

export const assembleImage = (body: AssembleBody) =>
  $fetch<AssembleResponse>(`${API}/assemble-image`, { method: "POST", body });

export const saveImage = ({ downloadId, fileName }: AssembleResponse) => {
  const link = document.createElement("a");
  link.href = `${API}/download-image?${new URLSearchParams({ downloadId })}`;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
};

// SSE 流结束（完成、报错、断线、取消）时一并关闭连接
export const pullLayers = (
  imageName: string,
  token: string,
  layers: DockerLayer[],
  onProgress: (progress: LayerDownloadProgress) => void,
  signal: AbortSignal
) => {
  const query = new URLSearchParams({ imageName, token, layers: JSON.stringify(layers) });
  const source = new EventSource(`${API}/pull-image?${query}`);

  return new Promise<DownloadSummary>((resolve, reject) => {
    source.onmessage = ({ data }) => {
      const message: PullMessage = JSON.parse(data);
      if ("error" in message) reject(new Error(message.error));
      else if ("summary" in message) resolve(message.summary);
      else onProgress(message);
    };
    source.onerror = () => reject(new Error("下载连接中断"));
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }).finally(() => source.close());
};
