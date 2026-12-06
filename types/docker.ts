// #region 通用
export type DockerDescriptor = {
  digest: string;
  mediaType: string;
  size: number;
};

export type Paged<T> = {
  count: number;
  results: T[];
};
// #endregion

// #region Manifest
export type DockerPlatform = {
  architecture: string;
  os: string;
  variant?: string;
};

export type DockerConfig = DockerDescriptor;
export type DockerLayer = DockerDescriptor;
export type ManifestEntry = DockerDescriptor & { platform: DockerPlatform };

export type ManifestResponse = {
  manifests: ManifestEntry[];
  mediaType: string;
  schemaVersion: number;
};

export type ManifestDetailResponse = {
  config: DockerConfig;
  layers: DockerLayer[];
  mediaType: string;
  schemaVersion: number;
};
// #endregion

// #region 搜索与标签
export type DockerSearchResult = {
  name: string;
  namespace: string;
  fullName: string;
  description?: string;
  is_official?: boolean;
  star_count?: number;
  pull_count?: number;
};

export type DockerTagResult = {
  name: string;
  last_updated?: string;
};

export type DockerSearchResponse = Paged<DockerSearchResult>;
export type DockerTagResponse = Paged<DockerTagResult>;
// #endregion

// #region 拉取与组装
export type TokenResponse = {
  token: string;
};

export type DownloadProgress = {
  downloadedSize: number;
  totalSize: number;
  percentage: number;
};

export type LayerDownloadProgress = DownloadProgress & { layerDigest: string };

export type DownloadSummary = {
  total: number;
  skipped: number;
  downloaded: number;
};

export type AssembleManifest = {
  config: DockerConfig;
  layers: DockerLayer[];
  platform: DockerPlatform;
};

export type AssembleBody = {
  imageName: string;
  tag: string;
  token: string;
  manifest: AssembleManifest;
};

export type AssembleResponse = {
  downloadId: string;
  fileName: string;
};
// #endregion
