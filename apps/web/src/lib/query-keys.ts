export const queryKeys = {
  auth: {
    me: () => ["auth", "me"] as const,
  },
  dashboard: {
    stats: () => ["dashboard", "stats"] as const,
  },
  sourceVideos: {
    all: () => ["source-videos"] as const,
    list: (params?: { cursor?: string; limit?: number; status?: string; q?: string }) =>
      ["source-videos", "list", params] as const,
    detail: (id: string) => ["source-videos", "detail", id] as const,
    job: (id: string) => ["source-videos", "job", id] as const,
    transcript: (id: string) => ["source-videos", "transcript", id] as const,
    candidates: (id: string) => ["source-videos", "candidates", id] as const,
    shorts: (id: string) => ["source-videos", "shorts", id] as const,
  },
  shorts: {
    all: () => ["shorts"] as const,
    detail: (id: string) => ["shorts", "detail", id] as const,
    uploadStatus: (id: string) => ["shorts", "upload-status", id] as const,
  },
  presets: {
    all: () => ["subtitle-presets"] as const,
  },
  youtube: {
    account: () => ["youtube", "account"] as const,
  },
};

