/* Ant Arena doesn't use Supabase Storage, but supabase-js always bundles its client. vite.config.ts puts this empty
   stand-in there instead, which makes the first load smaller. To use Storage one day, remove that alias. */
export class StorageApiError extends Error {}
export class StorageClient {}
