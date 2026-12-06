<template>
  <UInputMenu
    :model-value="selectedValue"
    :query="query"
    :search="searchImages"
    :debounce="300"
    :loading="loading"
    option-attribute="label"
    value-attribute="value"
    placeholder="镜像名称（支持搜索）"
    class="w-full"
    @update:model-value="handleSelect"
    @update:query="handleQueryUpdate"
  >
    <template #option="{ option }">
      <div class="flex flex-col">
        <div class="text-sm text-gray-900 font-medium">
          {{ option.label }}
          <span v-if="option.isOfficial" class="ml-1 text-xs text-green-600">官方</span>
        </div>
        <div class="text-xs text-gray-500 truncate">
          <span v-if="option.description">{{ option.description }}</span>
          <span v-else>暂无描述</span>
          <span v-if="typeof option.pulls === 'number'" class="ml-2">
            下载量 {{ formatCount(option.pulls) }}
          </span>
        </div>
      </div>
    </template>
    <template #option-empty>
      <span v-if="error" class="text-red-500">{{ error }}</span>
      <span v-else-if="isQueryTooShort(query)" class="text-gray-500">
        请输入至少 {{ MIN_QUERY_LENGTH }} 个字符
      </span>
      <span v-else-if="loading" class="text-gray-500">搜索中…</span>
      <span v-else class="text-gray-500">未找到匹配的镜像</span>
    </template>
    <template #empty>
      <span class="text-gray-500">请输入至少 {{ MIN_QUERY_LENGTH }} 个字符</span>
    </template>
  </UInputMenu>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useVModel } from "@vueuse/core";
import * as _ from "lodash-es";
import type { DockerSearchResponse } from "~/types/docker";

type SearchOption = {
  label: string;
  value: string;
  description?: string;
  isOfficial?: boolean;
  pulls?: number;
};

const props = defineProps<{
  modelValue: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const inputValue = useVModel(props, "modelValue", emit);
const MIN_QUERY_LENGTH = 2;
const isQueryTooShort = (keyword: string) => _.trim(keyword).length < MIN_QUERY_LENGTH;
const formatCount = new Intl.NumberFormat("zh-CN").format;

const query = ref(inputValue.value || "");
const selectedValue = ref<string>();
const ignoreNextQueryClear = ref(false);
const { options, loading, error, load, reset } = useRemoteOptions<SearchOption>("搜索失败，请稍后重试");

// 传 search 而不是 options：组件不会再按名字对结果做二次前端过滤，
// 否则 "redis stack" 这类按描述命中、名字不含关键词的结果会被全部丢掉
const searchImages = async (keyword: string) => {
  if (isQueryTooShort(keyword)) {
    reset();
    return [];
  }
  await load(async () => {
    const { results } = await $fetch<DockerSearchResponse>("/api/docker/search", {
      params: { query: _.trim(keyword), pageSize: 10 },
    });
    return _.map(results, (item) => ({
      label: item.fullName,
      value: item.fullName,
      description: item.description,
      isOfficial: item.is_official,
      pulls: item.pull_count,
    }));
  });
  return options.value;
};

const handleSelect = (value: string) => {
  ignoreNextQueryClear.value = true;
  selectedValue.value = value;
  inputValue.value = value;
  query.value = value;
};

const handleQueryUpdate = (value: string) => {
  if (value === "" && ignoreNextQueryClear.value) {
    ignoreNextQueryClear.value = false;
    return;
  }
  ignoreNextQueryClear.value = false;
  query.value = value;
  inputValue.value = value;
  if (selectedValue.value && selectedValue.value !== value) {
    selectedValue.value = undefined;
  }
};

watch(
  () => inputValue.value,
  (value) => {
    if (value !== query.value) {
      query.value = value || "";
    }
    if (selectedValue.value && selectedValue.value !== value) {
      selectedValue.value = undefined;
    }
  }
);
</script>
