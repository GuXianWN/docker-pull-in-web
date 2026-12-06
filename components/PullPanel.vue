<template>
  <div class="space-y-6">
    <Transition
      appear
      enter-active-class="transition duration-700 ease-out"
      enter-from-class="opacity-0 -translate-y-4"
      enter-to-class="opacity-100 translate-y-0"
    >
      <div class="bg-gray-50 p-6 rounded-xl transition-shadow duration-300 hover:shadow-md">
        <div class="grid grid-cols-2 gap-4 mb-4">
          <ImageSearchInput v-model="imageName" />
          <TagSearchInput v-model="tag" :image-name="imageName" />
        </div>

        <UButton
          block
          @click="initPlatforms"
          :disabled="!canFetchPlatforms"
          color="gray"
          variant="solid"
          class="transition-all duration-200 active:scale-[0.98]"
        >
          获取平台信息
        </UButton>
      </div>
    </Transition>

    <Transition name="slide">
      <div v-if="platforms.length" class="bg-gray-50 p-6 rounded-xl transition-shadow duration-300 hover:shadow-md">
        <PlatformSelector :platforms="platforms" @update:platform="selectedPlatform = $event" />

        <UButton
          block
          class="mt-4 transition-all duration-200 active:scale-[0.98]"
          @click="handlePull"
          :disabled="!canPull"
          color="gray"
          variant="solid"
        >
          拉取镜像
        </UButton>
      </div>
    </Transition>

    <Transition name="slide">
      <UAlert v-if="error" color="red" variant="soft" title="Error" :description="error" />
    </Transition>

    <Transition name="slide">
      <UCard v-if="downloadSummary" class="bg-gray-50 transition-shadow duration-300 hover:shadow-md">
        <template #header>
          <h3 class="text-lg font-bold">Download Complete!</h3>
        </template>

        <div class="space-y-2">
          <p class="text-gray-700">
            Total: {{ downloadSummary.total }} layers
            <span class="text-sm text-gray-500">
              (New Download: {{ downloadSummary.downloaded }},
              Already Exists: {{ downloadSummary.skipped }})
            </span>
          </p>
          <p class="text-sm text-gray-500">
            Image file has started downloading, please check your browser download list.
          </p>
        </div>
      </UCard>
    </Transition>

    <LayerProgress v-if="showProgress" :progress-data="downloadProgress" />
  </div>
</template>

<script setup lang="ts">
import * as _ from "lodash-es";
import type { DockerPlatform, DownloadProgress, DownloadSummary } from "~/types/docker";

// #region State
const imageName = ref("");
const tag = ref("");
const loading = ref(false);
const error = ref("");
const platforms = ref<DockerPlatform[]>([]);
const selectedPlatform = ref<DockerPlatform | null>(null);
const downloadProgress = ref<Record<string, DownloadProgress>>({});
const downloadSummary = ref<DownloadSummary | null>(null);
let pullController: AbortController | null = null;
// #endregion

// #region Computed
const canFetchPlatforms = computed(() => !!imageName.value && !!tag.value && !loading.value);
const canPull = computed(() => canFetchPlatforms.value && !!selectedPlatform.value);
const showProgress = computed(() => !_.isEmpty(downloadProgress.value) && !downloadSummary.value);
// #endregion

// #region Reset
const resetDownload = () => {
  downloadProgress.value = {};
  downloadSummary.value = null;
};

const resetAll = () => {
  pullController?.abort();
  resetDownload();
  platforms.value = [];
  selectedPlatform.value = null;
  error.value = "";
};

watch([imageName, tag], resetAll);
onBeforeUnmount(() => pullController?.abort());
// #endregion

// #region Actions
// 接口失败时 FetchError.message 会带上完整请求 URL（含 token），不能直接展示；优先用服务端返回的提示
const toErrorMessage = (e: unknown, fallbackMessage: string) =>
  _.get(e, "data.message") || (_.has(e, "data") ? fallbackMessage : _.get(e, "message", fallbackMessage));

// 统一处理 loading 与错误展示；主动取消（AbortError）不算错误
const run = (task: () => Promise<void>, fallbackMessage: string) => {
  loading.value = true;
  error.value = "";
  return task()
    .catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(fallbackMessage, e);
      error.value = toErrorMessage(e, fallbackMessage);
    })
    .finally(() => {
      loading.value = false;
    });
};

// token 有效期较短，每次操作都重新获取
const loadManifests = async () => {
  const token = await fetchToken(imageName.value);
  const { manifests } = await fetchManifests(imageName.value, tag.value, token);
  return { token, manifests };
};

const initPlatforms = () =>
  run(async () => {
    platforms.value = [];
    selectedPlatform.value = null;
    resetDownload();
    const { manifests } = await loadManifests();
    platforms.value = _.map(manifests, "platform");
  }, "获取平台信息失败");

const handlePull = () =>
  run(async () => {
    const platform = _.pick(selectedPlatform.value, ["architecture", "os"]);
    resetDownload();
    const controller = (pullController = new AbortController());

    const { token, manifests } = await loadManifests();
    const target = _.find(manifests, { platform });
    if (!target) {
      throw new Error(`未找到 ${platform.architecture}/${platform.os} 平台的镜像`);
    }

    const detail = await fetchManifestDetail(imageName.value, target, token);
    downloadProgress.value = _.mapValues(_.keyBy(detail.layers, "digest"), ({ size }) => ({
      downloadedSize: 0,
      totalSize: size,
      percentage: 0,
    }));
    downloadSummary.value = await pullLayers(
      imageName.value,
      token,
      detail.layers,
      (progress) => {
        downloadProgress.value[progress.layerDigest] = progress;
      },
      controller.signal
    );

    await assembleImage({
      imageName: imageName.value,
      tag: tag.value,
      token,
      manifest: { config: detail.config, layers: detail.layers, platform: target.platform },
    })
      .then(saveImage)
      .catch((e: unknown) => {
        console.error("组装镜像时出错:", e);
        throw new Error("组装镜像失败");
      });
  }, "拉取失败");
// #endregion
</script>
