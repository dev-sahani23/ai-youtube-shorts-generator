import * as React from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Play,
  Pause,
  RotateCcw,
  Save,
  Check,
  Upload,
  Sparkles,
  Type,
  Sliders,
  ArrowLeft,
  AlertCircle,
  Scissors,
} from "lucide-react";
import { YoutubeIcon } from "../../components/icons/YoutubeIcon.js";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Button } from "../../components/ui/button.js";
import { Input } from "../../components/ui/input.js";
import { Badge } from "../../components/ui/badge.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/card.js";
import { Slider } from "../../components/ui/slider.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../../components/ui/dialog.js";
import { formatDuration } from "../../lib/utils.js";
import type {
  GeneratedShortDTO,
  SubtitlePreset,
  SubtitleStyleConfig,
  YouTubeAccountDTO,
} from "@youtube-short/shared";

export function ShortEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // State
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [hashtags, setHashtags] = React.useState<string[]>([]);
  const [tagInput, setTagInput] = React.useState("");
  const [startTime, setStartTime] = React.useState(0);
  const [endTime, setEndTime] = React.useState(30);
  const [styleConfig, setStyleConfig] = React.useState<SubtitleStyleConfig>({
    fontFamily: "Montserrat-Bold",
    fontSize: 38,
    primaryColor: "&H00FFFFFF",
    highlightColor: "&H0000FFFF",
    outlineColor: "&H00000000",
    outlineWidth: 3,
    backColor: "&H80000000",
    position: "bottom",
    alignment: 2,
    marginV: 220,
    marginH: 60,
    maxLines: 2,
    maxCharsPerLine: 24,
    karaokeEffect: true,
  });

  const [activeTab, setActiveTab] = React.useState<"style" | "metadata">("style");
  const [uploadModalOpen, setUploadModalOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<{ type: "success" | "error"; text: string } | null>(null);

  const videoRef = React.useRef<HTMLVideoElement>(null);

  // Fetch Short Data
  const { data: shortData, isLoading } = useQuery<{ short: GeneratedShortDTO }>({
    queryKey: queryKeys.shorts.detail(id!),
    queryFn: () => apiClient.get<{ short: GeneratedShortDTO }>(`/api/shorts/${id}`),
    enabled: !!id,
  });

  const short = shortData?.short ?? (shortData as unknown as GeneratedShortDTO);

  // Fetch Subtitle Presets
  const { data: presetsData } = useQuery<{ presets: SubtitlePreset[] }>({
    queryKey: queryKeys.presets.all(),
    queryFn: () => apiClient.get<{ presets: SubtitlePreset[] }>("/api/subtitle-presets"),
  });

  // Fetch YouTube Account for Publish dialog
  const { data: ytData } = useQuery<{ account: YouTubeAccountDTO | null }>({
    queryKey: queryKeys.youtube.account(),
    queryFn: () => apiClient.get<{ account: YouTubeAccountDTO | null }>("/api/youtube/account"),
  });

  // Synchronize state when short loads
  React.useEffect(() => {
    if (short) {
      setTitle(short.title);
      setDescription(short.description || "");
      setHashtags(short.hashtags || []);
      setStartTime(short.startTime);
      setEndTime(short.endTime);
      if (short.subtitleTrack?.styleConfig) {
        setStyleConfig((prev) => ({
          ...prev,
          ...(short.subtitleTrack?.styleConfig as unknown as Partial<SubtitleStyleConfig>),
        }));
      }
    }
  }, [short]);

  // Video Time Update Listener
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
      // Loop within trimmed range
      if (videoRef.current.currentTime >= endTime) {
        videoRef.current.currentTime = startTime;
        if (!isPlaying) {
          videoRef.current.pause();
        }
      }
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      if (videoRef.current.currentTime < startTime || videoRef.current.currentTime >= endTime) {
        videoRef.current.currentTime = startTime;
      }
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Keyboard navigation shortcuts
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        if (videoRef.current) {
          videoRef.current.currentTime = Math.max(startTime, videoRef.current.currentTime - 1);
        }
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        if (videoRef.current) {
          videoRef.current.currentTime = Math.min(endTime, videoRef.current.currentTime + 1);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying, startTime, endTime]);

  // Mutations
  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.patch<{ short: GeneratedShortDTO }>(`/api/shorts/${id}`, {
        title,
        description,
        hashtags,
        startTime,
        endTime,
        subtitleStyle: styleConfig,
      });
      return res.short;
    },
    onSuccess: () => {
      setStatusMessage({ type: "success", text: "Draft saved successfully." });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
    },
    onError: (err: unknown) => {
      setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Save failed" });
    },
  });

  const renderMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ message: string; version: number }>(`/api/shorts/${id}/render`, {
        version: short?.version ?? 0,
      });
      return res;
    },
    onSuccess: () => {
      setStatusMessage({ type: "success", text: "Re-render queued. Video will refresh when processing finishes." });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
    },
    onError: (err: unknown) => {
      setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Render trigger failed" });
    },
  });

  const approveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ short: GeneratedShortDTO }>(`/api/shorts/${id}/approve`);
      return res.short;
    },
    onSuccess: () => {
      setStatusMessage({ type: "success", text: "Short marked as APPROVED." });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ uploadJobId: string; status: string }>(`/api/shorts/${id}/upload`);
      return res;
    },
    onSuccess: () => {
      setUploadModalOpen(false);
      setStatusMessage({ type: "success", text: "YouTube upload dispatched to background queue!" });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
    },
    onError: (err: unknown) => {
      setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Upload dispatch failed" });
    },
  });

  // Hashtag chip management
  const addHashtag = () => {
    const clean = tagInput.trim().replace(/^#/, "");
    if (clean && !hashtags.includes(`#${clean}`)) {
      setHashtags([...hashtags, `#${clean}`]);
      setTagInput("");
    }
  };

  const removeHashtag = (tag: string) => {
    setHashtags(hashtags.filter((t) => t !== tag));
  };

  const duration = Math.round(endTime - startTime);

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <Link to={`/videos/${short?.sourceVideoId ?? ""}/candidates`}>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-zinc-400">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white truncate max-w-md">
                {title || "Short Editor"}
              </h1>
              <Badge variant={short?.status === "PUBLISHED" ? "success" : short?.status === "APPROVED" ? "info" : "secondary"}>
                {short?.status || "DRAFT"}
              </Badge>
            </div>
            <p className="text-xs text-zinc-400">
              Duration: {duration}s (YouTube Shorts requires 15s - 60s)
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => saveMutation.mutate()}
            isLoading={saveMutation.isPending}
            className="gap-1.5"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Draft</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => renderMutation.mutate()}
            isLoading={renderMutation.isPending}
            className="gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Re-render</span>
          </Button>

          {short?.status !== "APPROVED" && short?.status !== "PUBLISHED" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => approveMutation.mutate()}
              isLoading={approveMutation.isPending}
              className="gap-1.5 border-emerald-700/60 text-emerald-300 hover:bg-emerald-950/40"
            >
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Approve</span>
            </Button>
          )}

          <Button
            size="sm"
            onClick={() => setUploadModalOpen(true)}
            className="bg-red-600 hover:bg-red-700 text-white gap-1.5 shadow-md"
            data-testid="publish-youtube-btn"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Publish to YouTube</span>
          </Button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-xs ${
            statusMessage.type === "success"
              ? "bg-emerald-950/60 border border-emerald-800 text-emerald-300"
              : "bg-red-950/60 border border-red-800 text-red-300"
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="ml-auto text-xs underline opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Editor Body Grid: Left Preview + Right Customizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: 9:16 Video Canvas Player & Trimmer (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="border-zinc-800 bg-zinc-900/80 overflow-hidden flex flex-col items-center p-4">
            {/* 9:16 Vertical Video Frame with Simulated Subtitle Overlay */}
            <div className="relative aspect-[9/16] w-full max-w-[340px] bg-black rounded-xl overflow-hidden shadow-2xl border border-zinc-800 group" data-testid="short-player">
              <video
                ref={videoRef}
                src={
                  short?.storagePath
                    ? `/api/media/shorts/${short.id}/preview`
                    : `/api/media/source/${short?.sourceVideoId ?? ""}/stream`
                }
                className="h-full w-full object-cover"
                onTimeUpdate={handleTimeUpdate}
                onClick={togglePlay}
                playsInline
              />

              {/* Real-time Subtitle CSS Overlay */}
              <div
                className={`absolute inset-x-4 pointer-events-none transition-all flex flex-col items-center text-center ${
                  styleConfig.position === "top"
                    ? "top-10"
                    : styleConfig.position === "center"
                    ? "top-1/2 -translate-y-1/2"
                    : "bottom-14"
                }`}
              >
                <div
                  style={{
                    fontSize: `${styleConfig.fontSize ? styleConfig.fontSize / 2.2 : 18}px`,
                    fontFamily: styleConfig.fontFamily?.includes("Montserrat") ? "Montserrat, sans-serif" : "Impact, sans-serif",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    color: "#FFFFFF",
                    textShadow: "2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.8)",
                    letterSpacing: "0.05em",
                    lineHeight: 1.2,
                  }}
                  className="px-3 py-1 rounded bg-black/40 backdrop-blur-[2px]"
                >
                  <span className="text-yellow-300">VIRAL HOOK</span> SAMPLE TEXT
                </div>
              </div>

              {/* Big Play/Pause Overlay */}
              {!isPlaying && (
                <div
                  className="absolute inset-0 bg-black/30 flex items-center justify-center cursor-pointer"
                  onClick={togglePlay}
                >
                  <div className="h-14 w-14 rounded-full bg-red-600/90 flex items-center justify-center text-white shadow-lg hover:scale-110 transition-transform">
                    <Play className="h-6 w-6 fill-white ml-1" />
                  </div>
                </div>
              )}
            </div>

            {/* Video Controls Bar */}
            <div className="w-full max-w-[340px] mt-4 flex items-center justify-between text-xs text-zinc-400">
              <Button variant="ghost" size="sm" onClick={togglePlay} className="h-8 gap-1.5">
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </Button>
              <span className="font-mono">
                {formatDuration(currentTime)} / {formatDuration(endTime)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = startTime;
                  }
                }}
                className="h-8 text-zinc-400"
              >
                Reset
              </Button>
            </div>
          </Card>

          {/* Dual-Handle Trim Timeline */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-4 space-y-3" data-testid="trim-timeline">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-200">
                <Scissors className="h-3.5 w-3.5 text-red-500" />
                <span>Trim Short Range</span>
              </div>
              <span className="text-zinc-400 font-mono">
                {formatDuration(startTime)} ➔ {formatDuration(endTime)} ({duration}s)
              </span>
            </div>

            <Slider
              value={[startTime, endTime]}
              min={0}
              max={Math.max(60, endTime + 10)}
              step={0.5}
              onValueChange={(vals) => {
                const s = vals[0] ?? 0;
                const e = vals[1] ?? 30;
                if (e - s >= 5) {
                  setStartTime(s);
                  setEndTime(e);
                }
              }}
              className="py-2"
            />

            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Shortcut: Space to Play/Pause, Left/Right arrow keys to nudge</span>
              <span className={duration > 60 || duration < 15 ? "text-amber-400 font-medium" : "text-emerald-400 font-medium"}>
                {duration >= 15 && duration <= 60 ? "✓ YouTube Shorts compliant" : "⚠ Must be 15s to 60s"}
              </span>
            </div>
          </Card>
        </div>

        {/* Right Column: Customization Sidebar (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Subtitle / Metadata Switcher */}
          <div className="flex rounded-lg bg-zinc-900 p-1 border border-zinc-800">
            <button
              type="button"
              onClick={() => setActiveTab("style")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === "style" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              <span>Subtitle Styling</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("metadata")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === "metadata" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Short Metadata</span>
            </button>
          </div>

          {activeTab === "style" ? (
            <Card className="border-zinc-800 bg-zinc-900/60 space-y-4 p-5">
              <div>
                <CardTitle className="text-sm">Subtitle Style Presets</CardTitle>
                <CardDescription className="text-xs">
                  Pick a viral preset or fine-tune font & animations.
                </CardDescription>
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-2 gap-2">
                {presetsData?.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setStyleConfig((prev) => ({ ...prev, ...preset.style }))}
                    className="p-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 hover:border-red-500/50 hover:bg-zinc-800/40 text-left transition-all"
                  >
                    <div className="text-xs font-bold text-white truncate">{preset.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">{preset.description}</div>
                  </button>
                ))}
              </div>

              {/* Custom Properties */}
              <div className="space-y-4 pt-3 border-t border-zinc-800 text-xs">
                {/* Font Size */}
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-zinc-300 font-medium">Font Size</span>
                    <span className="text-zinc-400 font-mono">{styleConfig.fontSize ?? 38}px</span>
                  </div>
                  <Slider
                    value={[styleConfig.fontSize ?? 38]}
                    min={20}
                    max={60}
                    step={2}
                    onValueChange={([val]) => setStyleConfig((prev) => ({ ...prev, fontSize: val ?? 38 }))}
                  />
                </div>

                {/* Subtitle Position */}
                <div className="space-y-1.5">
                  <label className="text-zinc-300 font-medium block">Vertical Position</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["bottom", "center", "top"] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setStyleConfig((prev) => ({ ...prev, position: pos }))}
                        className={`py-1.5 rounded-md border text-xs capitalize ${
                          styleConfig.position === pos
                            ? "border-red-500 bg-red-950/20 text-white font-semibold"
                            : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Karaoke Animation Toggle */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-950 border border-zinc-800">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-white">Word Karaoke Animation</div>
                    <div className="text-[10px] text-zinc-400">Highlights words actively as spoken</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={styleConfig.karaokeEffect ?? true}
                    onChange={(e) => setStyleConfig((prev) => ({ ...prev, karaokeEffect: e.target.checked }))}
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-red-600 focus:ring-red-500 cursor-pointer"
                  />
                </div>
              </div>
            </Card>
          ) : (
            <Card className="border-zinc-800 bg-zinc-900/60 space-y-4 p-5">
              <div>
                <CardTitle className="text-sm">YouTube Metadata</CardTitle>
                <CardDescription className="text-xs">
                  Optimize title, tags, and description for maximum YouTube Shorts feed distribution.
                </CardDescription>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label className="font-semibold text-zinc-300">Short Title</label>
                  <span className="text-zinc-400 font-mono">{title.length}/100</span>
                </div>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, 100))}
                  placeholder="Catchy YouTube Short title..."
                  className="bg-zinc-950 border-zinc-700 text-sm"
                  required
                />
              </div>

              {/* Hashtags */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300 block">Hashtags</label>
                <div className="flex gap-2">
                  <Input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addHashtag())}
                    placeholder="Add tag (e.g. #shorts, #viral)..."
                    className="bg-zinc-950 border-zinc-700 text-xs h-8"
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={addHashtag} className="h-8">
                    Add
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-xs text-zinc-200"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => removeHashtag(tag)}
                        className="text-zinc-400 hover:text-white"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300 block">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Engaging short description..."
                  rows={4}
                  className="w-full rounded-md border border-zinc-700 bg-zinc-950 p-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Publish to YouTube Dialog */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-red-500 font-semibold text-sm">
              <YoutubeIcon className="h-5 w-5" />
              <span>Publish Short</span>
            </div>
            <DialogTitle>Upload to YouTube</DialogTitle>
            <DialogDescription>
              Your Short will be uploaded directly to your connected YouTube channel with private visibility.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1.5">
              <div className="text-zinc-400">Target Channel</div>
              <div className="text-sm font-semibold text-white">
                {ytData?.account?.channelTitle || "Default Connected Channel"}
              </div>
              {ytData?.account?.needsReauth && (
                <div className="text-amber-400 text-xs">
                  ⚠ Your channel needs re-authorization before upload.
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
              <div className="text-zinc-400">Metadata Preview</div>
              <div className="font-semibold text-zinc-200 truncate">{title}</div>
              <div className="text-zinc-400 text-[11px] truncate">{hashtags.join(" ")}</div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setUploadModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white gap-2"
              onClick={() => uploadMutation.mutate()}
              isLoading={uploadMutation.isPending}
            >
              <Upload className="h-4 w-4" />
              <span>Dispatch Upload</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
