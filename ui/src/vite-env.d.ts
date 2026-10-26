/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BLOB_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
