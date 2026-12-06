<template>
  <USelectMenu
    :key="imageName"
    v-model="inputValue"
    :options="menuOptions"
    searchable
    clear-search-on-close
    :loading="loading"
    option-attribute="label"
    value-attribute="value"
    placeholder="选择 Tag"
    searchable-placeholder="搜索 Tag，如 3.12-slim"
    class="w-full"
    @open="fetchTags('')"
    @update:query="debouncedFetchTags"
  >
    <template #option="{ option }">
      <div class="flex flex-col">
        <span class="text-sm text-gray-900 font-medium">{{ option.label }}</span>
        <span v-if="option.lastUpdated" class="text-xs text-gray-500">
          更新于 {{ formatTime(option.lastUpdated) }}
        </span>
      </div>
    </template>
    <template #option-empty>
      <span v-if="error" class="text-red-500">{{ error }}</span>
      <span v-else-if="loading" class="text-gray-500">搜索中…</span>
      <span v-else class="text-gray-500">未找到匹配的标签</span>
    </template>
    <template #empty>
      <span v-if="error" class="text-red-500">{{ error }}</span>
      <span v-else-if="!imageName.trim()" class="text-gray-500">请先输入镜像名称</span>
      <span v-else-if="loading" class="text-gray-500">加载中…</span>
      <span v-else class="text-gray-500">暂无可用标签</span>
    </template>
  </USelectMenu>
</template>

<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";
import { useVModel } from "@vueuse/core";
import * as _ from "lodash-es";
import type { DockerTagResponse } from "~/types/docker";

type TagOption = {
  label: string;
  value: string;
  lastUpdated?: string;
};

const props = defineProps<{
  modelValue: string;
  imageName: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const TAG_PAGE_SIZE = 25;
const timeFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const inputValue = useVModel(props, "modelValue", emit);
const { options, loading, error, load, reset } = useRemoteOptions<TagOption>("获取失败，请稍后重试");

// 关闭下拉会清空搜索词并换回默认列表，已选 tag 可能不在其中，此时触发器会退回显示占位符，所以始终把已选项补进去
const menuOptions = computed(() =>
  inputValue.value && !_.some(options.value, { value: inputValue.value })
    ? [...options.value, { label: inputValue.value, value: inputValue.value }]
    : options.value
);

const formatTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : timeFormatter.format(date);
};

// 常见镜像有上千个 tag，只拉首页再在前端过滤会让大多数版本选不到，所以按名字交给服务端搜索。
// 记录上一次的关键词，避免打开/清空搜索框时重复请求同一份数据
let lastKeyword: string | undefined;

const fetchTags = async (keyword: string) => {
  const trimmed = _.trim(keyword);
  if (!props.imageName.trim() || trimmed === lastKeyword) return;
  lastKeyword = trimmed;
  await load(async () => {
    const { results } = await $fetch<DockerTagResponse>("/api/docker/tags", {
      params: { imageName: props.imageName, query: trimmed, pageSize: TAG_PAGE_SIZE },
    });
    return _.map(results, ({ name, last_updated }) => ({ label: name, value: name, lastUpdated: last_updated }));
  });
};

const debouncedFetchTags = _.debounce(fetchTags, 300);

// 旧 tag 和旧列表都属于上一个镜像，换镜像后必须清空，否则会拿旧 tag 去请求新镜像。
// 组件上的 key 同时重建下拉，清掉它内部残留的搜索词，否则新镜像的 tag 会被旧搜索词过滤光
watch(
  () => props.imageName,
  () => {
    inputValue.value = "";
    lastKeyword = undefined;
    debouncedFetchTags.cancel();
    reset();
  }
);

onBeforeUnmount(() => debouncedFetchTags.cancel());
</script>
