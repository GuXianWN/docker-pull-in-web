<template>
  <UContainer class="max-w-2xl py-10">
    <Transition
      appear
      enter-active-class="transition duration-700 ease-out"
      enter-from-class="opacity-0 -translate-y-4"
      enter-to-class="opacity-100 translate-y-0"
    >
      <div class="text-center mb-12">
        <h1 class="text-3xl font-bold tracking-tight">Docker Registry Puller</h1>
        <p class="text-gray-500 mt-2">Pull and download Docker images from registry</p>
      </div>
    </Transition>

    <PullPanel />
  </UContainer>
</template>
