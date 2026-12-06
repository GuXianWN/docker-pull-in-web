import type { Ref } from "vue";

export const useRemoteOptions = <T>(failureMessage: string) => {
  const options = ref([]) as Ref<T[]>;
  const loading = ref(false);
  const error = ref("");

  const reset = () => {
    options.value = [];
    error.value = "";
    loading.value = false;
  };

  const load = async (fetcher: () => Promise<T[]>) => {
    loading.value = true;
    error.value = "";
    try {
      options.value = await fetcher();
    } catch (e) {
      console.error(failureMessage, e);
      error.value = failureMessage;
      options.value = [];
    } finally {
      loading.value = false;
    }
  };

  return { options, loading, error, load, reset };
};
