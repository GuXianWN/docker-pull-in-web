export const REGISTRY_URL = "https://registry-1.docker.io/v2";
export const HUB_URL = "https://hub.docker.com/v2";
export const AUTH_URL = "https://auth.docker.io/token";

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
