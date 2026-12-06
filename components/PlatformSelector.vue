<template>
  <Transition
    appear
    enter-active-class="transition-all duration-300 ease-out"
    enter-from-class="opacity-0 -translate-y-4"
    enter-to-class="opacity-100 translate-y-0"
  >
    <div class="flex gap-3">
      <USelectMenu
        v-model="selectedArch"
        :options="availableArchitectures"
        placeholder="选择架构"
        class="flex-1"
        @update:model-value="handleChange"
      />
      <USelectMenu
        v-model="selectedOS"
        :options="availableOS"
        placeholder="选择操作系统"
        class="flex-1"
        @update:model-value="handleChange"
      />
    </div>
  </Transition>
</template>

<script setup lang="ts">
import * as _ from "lodash-es";
import type { DockerPlatform } from "~/types/docker";

const props = defineProps<{
  platforms: DockerPlatform[];
}>();

const emit = defineEmits<{
  (e: "update:platform", platform: DockerPlatform): void;
}>();

const selectedArch = ref("");
const selectedOS = ref("");

const availableArchitectures = computed(() => _.uniq(_.map(props.platforms, "architecture")));
const availableOS = computed(() => _.uniq(_.map(props.platforms, "os")));

const handleChange = () => {
  if (selectedArch.value && selectedOS.value) {
    emit("update:platform", { architecture: selectedArch.value, os: selectedOS.value });
  }
};
</script>
