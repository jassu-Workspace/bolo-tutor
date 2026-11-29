/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the API server, without a path. Public: it ships to the browser. */
  readonly VITE_API_BASE?: string;
}
