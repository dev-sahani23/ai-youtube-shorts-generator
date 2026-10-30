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
  Eye,
  Film,
  Volume2,
  Wand2,
} from "lucide-react";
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
  SubtitleStyle,
  SubtitleChunk,
  YouTubeAccountDTO,
} from "@youtube-short/shared";
import {
  SubtitleAnimation,
  ShortTransition,
  clipConfig,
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

  // Ghost range suggested by AI boundary snapping
  const [ghostRange, setGhostRange] = React.useState<{ start: number; end: number; reason?: string } | null>(null);

  // Transitions & silence trimming
  const [transition, setTransition] = React.useState<ShortTransition>(ShortTransition.FADE);
  const [trimSilence, setTrimSilence] = React.useState(false);
  const [hookOverlayText, setHookOverlayText] = React.useState("");
  const [showSafeZones, setShowSafeZones] = React.useState(false);

  // Subtitle styling
  const [styleConfig, setStyleConfig] = React.useState<SubtitleStyle>({
    fontFamily: "Montserrat-Bold",
    fontSizePx: 38,
    primaryColor: "&H00FFFFFF",
    highlightColor: "&H0000E5FF",
    outlineColor: "&H00000000",
    outlineWidth: 4,
    shadow: 2,
    alignment: 2,
    marginV: 480,
    uppercase: true,
    animation: SubtitleAnimation.KARAOKE_SWEEP,
    animationInMs: 150,
    animationOutMs: 150,
    maxWordsPerChunk: 4,
    maxCharsPerLine: 18,
    preset: "karaoke-neon",
  });

  const [activeTab, setActiveTab] = React.useState<"subtitles" | "transitions" | "metadata">("subtitles");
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

  // Fetch Subtitle Chunks for live preview
  const { data: subtitleData } = useQuery<{
    style: SubtitleStyle;
    chunks: SubtitleChunk[];
    animation: SubtitleAnimation;
    preset: string;
  }>({
    queryKey: ["shorts", id, "subtitles"],
    queryFn: () => apiClient.get(`/api/shorts/${id}/subtitles`),
    enabled: !!id,
  });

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
      setTransition(short.transition || ShortTransition.FADE);
      setTrimSilence(Boolean(short.trimSilence));
      setHookOverlayText(short.hookOverlayText || short.clipCandidate?.hookText || "");

      if (short.subtitleTrack?.styleConfig) {
        setStyleConfig((prev) => ({
          ...prev,
          ...(short.subtitleTrack?.styleConfig as unknown as Partial<SubtitleStyle>),
        }));
      }
    }
  }, [short]);

  // Video Time Update Listener
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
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
        startMs: Math.round(startTime * 1000),
        endMs: Math.round(endTime * 1000),
        transition,
        trimSilence,
        hookOverlayText,
        subtitleStyle: styleConfig,
      });
      return res.short;
    },
    onSuccess: () => {
      setStatusMessage({ type: "success", text: "Draft changes saved. Re-render when ready to update video." });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
      queryClient.invalidateQueries({ queryKey: ["shorts", id, "subtitles"] });
    },
    onError: (err: unknown) => {
      setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Save failed" });
    },
  });

  const updateSubtitlesMutation = useMutation({
    mutationFn: async (style: SubtitleStyle) => {
      const res = await apiClient.put<{ message: string }>(`/api/shorts/${id}/subtitles`, style);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shorts", id, "subtitles"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.shorts.detail(id!) });
    },
  });

  const snapBoundsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{
        startMs: number;
        endMs: number;
        startBoundary: string;
        endBoundary: string;
        reason: string;
      }>(`/api/shorts/${id}/suggest-bounds`, {
        startMs: Math.round(startTime * 1000),
        endMs: Math.round(endTime * 1000),
      });
      return res;
    },
    onSuccess: (data) => {
      const newStart = data.startMs / 1000;
      const newEnd = data.endMs / 1000;
      setGhostRange({ start: newStart, end: newEnd, reason: data.reason });
      setStartTime(newStart);
      setEndTime(newEnd);
      setStatusMessage({ type: "success", text: `Snapped: ${data.reason}` });
    },
    onError: (err: unknown) => {
      setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Snap failed" });
    },
  });

  const renderMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ message: string; version: number }>(`/api/shorts/${id}/render`, {
        forceRerender: true,
      });
      return res;
    },
    onSuccess: () => {
      setStatusMessage({ type: "success", text: "Render enqueued. Video will update once processing completes." });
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

  const duration = Math.round(endTime - startTime);
  const isTooShort = duration < clipConfig.MIN_SHORT_MS / 1000;
  const isTooLong = duration > clipConfig.MAX_SHORT_MS / 1000;

  // Active Subtitle Chunk for live preview
  const currentMs = Math.round((currentTime - startTime) * 1000);
  const activeChunk = subtitleData?.chunks?.find(
    (c) => currentMs >= c.startMs && currentMs <= c.endMs
  );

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
              <Badge variant="outline" className="text-xs font-mono text-cyan-300 border-cyan-800 bg-cyan-950/30">
                {duration}s
              </Badge>
            </div>
            <p className="text-xs text-zinc-400">
              Adaptive length moment &bull; Setup ➔ Payoff complete arc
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

      {/* Re-render Needed Banner */}
      {(short?.needsRerender || short?.renderIsStale) && (
        <div className="flex items-center justify-between p-3 rounded-lg bg-amber-950/40 border border-amber-800/80 text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Trim, subtitle, or transition settings were modified. Re-render to burn changes into final video.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => renderMutation.mutate()}
            className="h-7 text-xs border-amber-700 text-amber-300 hover:bg-amber-900/50"
          >
            Re-render Now
          </Button>
        </div>
      )}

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
        {/* Left Column: 9:16 Video Player with Live Animated Subtitles Preview & Safe Zone Overlay */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="border-zinc-800 bg-zinc-900/80 overflow-hidden flex flex-col items-center p-4">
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

              {/* YouTube Shorts Safe-Zone Guide Overlay */}
              {showSafeZones && (
                <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 border-2 border-dashed border-red-500/50">
                  <div className="bg-red-950/60 text-red-200 text-[10px] px-2 py-0.5 rounded self-center">
                    Top Safe Zone
                  </div>
                  <div className="absolute right-2 bottom-20 flex flex-col gap-2 items-center text-[9px] text-zinc-400 bg-black/60 p-1.5 rounded">
                    <span>❤️</span>
                    <span>💬</span>
                    <span>↗️</span>
                    <span>🎵</span>
                  </div>
                  <div className="bg-red-950/70 text-red-300 text-[10px] px-2 py-1 rounded text-center">
                    Bottom 20% UI Safe Zone (Clear of title & buttons)
                  </div>
                </div>
              )}

              {/* Hook Overlay Text preview for first 2.5s */}
              {hookOverlayText && currentMs <= 2500 && (
                <div className="absolute top-12 inset-x-4 pointer-events-none z-10 flex justify-center text-center">
                  <div className="px-3 py-1.5 rounded-lg bg-black/70 backdrop-blur-sm text-yellow-300 text-sm font-extrabold uppercase shadow-lg tracking-wide border border-yellow-500/30 animate-pulse">
                    {hookOverlayText}
                  </div>
                </div>
              )}

              {/* Live Animated Subtitle Overlay without re-render */}
              <div
                className="absolute inset-x-4 pointer-events-none z-10 flex flex-col items-center text-center transition-all"
                style={{
                  bottom: `${Math.round((styleConfig.marginV / 1920) * 100)}%`,
                }}
              >
                {activeChunk ? (
                  <div
                    style={{
                      fontSize: `${Math.round(styleConfig.fontSizePx / 2.2)}px`,
                      fontFamily: styleConfig.fontFamily?.includes("Montserrat")
                        ? "Montserrat, sans-serif"
                        : styleConfig.fontFamily?.includes("Poppins")
                        ? "Poppins, sans-serif"
                        : "Inter, sans-serif",
                      fontWeight: 800,
                      textTransform: styleConfig.uppercase ? "uppercase" : "none",
                      color: "#FFFFFF",
                      textShadow: "2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.8)",
                      letterSpacing: "0.04em",
                      lineHeight: 1.25,
                    }}
                    className={`px-3 py-1.5 rounded ${
                      styleConfig.preset === "boxed" ? "bg-black/85" : "bg-black/35 backdrop-blur-[2px]"
                    }`}
                  >
                    {activeChunk.words.map((w, wIdx) => {
                      const isWordActive = currentMs >= w.startMs && currentMs <= w.endMs;
                      const isKaraoke = styleConfig.animation === SubtitleAnimation.KARAOKE_SWEEP;
                      const isHighlighted = isKaraoke ? currentMs >= w.startMs : isWordActive;

                      return (
                        <span
                          key={wIdx}
                          className={`inline-block mx-0.5 transition-all duration-100 ${
                            w.emphasis
                              ? "font-black text-yellow-300 scale-105"
                              : isHighlighted
                              ? "text-yellow-300"
                              : "text-white"
                          }`}
                        >
                          {w.text}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[10px] text-zinc-500 italic opacity-40">
                    Live Subtitles Preview
                  </div>
                )}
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

            {/* Video Controls & Safe Zone Toggle */}
            <div className="w-full max-w-[340px] mt-4 flex items-center justify-between text-xs text-zinc-400">
              <Button variant="ghost" size="sm" onClick={togglePlay} className="h-8 gap-1.5">
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </Button>

              <button
                type="button"
                onClick={() => setShowSafeZones(!showSafeZones)}
                className={`flex items-center gap-1 text-[11px] px-2 py-1 rounded border transition-colors ${
                  showSafeZones
                    ? "border-red-500 bg-red-950/40 text-red-300"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Safe Zones</span>
              </button>

              <span className="font-mono">
                {formatDuration(currentTime)} / {formatDuration(endTime)}
              </span>
            </div>
            <div className="text-[10px] text-zinc-500 mt-2">
              Preview approximates final render. Subtitles are burned into video on render.
            </div>
          </Card>

          {/* Dual-Handle Trim Timeline with "Snap to Sentence" */}
          <Card className="border-zinc-800 bg-zinc-900/60 p-4 space-y-3" data-testid="trim-timeline">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-zinc-200">
                  <Scissors className="h-3.5 w-3.5 text-red-500" />
                  <span>Adaptive Trim Range</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => snapBoundsMutation.mutate()}
                  isLoading={snapBoundsMutation.isPending}
                  className="h-6 text-[11px] gap-1 border-purple-700/60 text-purple-300 hover:bg-purple-950/40"
                >
                  <Wand2 className="h-3 w-3 text-purple-400" />
                  <span>Snap to sentence</span>
                </Button>
              </div>

              <span className="text-zinc-400 font-mono">
                {formatDuration(startTime)} ➔ {formatDuration(endTime)} ({duration}s)
              </span>
            </div>

            <Slider
              value={[startTime, endTime]}
              min={0}
              max={Math.max(60, endTime + 10)}
              step={0.1}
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

            {/* Ghost range info */}
            {ghostRange && (
              <div className="text-[11px] text-purple-300/80 bg-purple-950/30 p-2 rounded border border-purple-900/40">
                AI Suggestion: {ghostRange.reason}
              </div>
            )}

            <div className="flex justify-between items-center text-[11px]">
              <span className="text-zinc-500 font-mono">
                Space = Play/Pause &bull; Left/Right = &plusmn;1s
              </span>
              <span
                className={
                  isTooShort
                    ? "text-red-400 font-medium"
                    : isTooLong
                    ? "text-amber-400 font-medium"
                    : "text-emerald-400 font-medium"
                }
              >
                {isTooShort
                  ? "⚠ Too short (< 12s) to contain a complete thought"
                  : isTooLong
                  ? "⚠ Exceeds standard Short duration (60s)"
                  : "✓ Complete moment arc"}
              </span>
            </div>
          </Card>
        </div>

        {/* Right Column: Customization Sidebar (Subtitles, Transitions, Metadata) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Tab Switcher */}
          <div className="flex rounded-lg bg-zinc-900 p-1 border border-zinc-800">
            <button
              type="button"
              onClick={() => setActiveTab("subtitles")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === "subtitles" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              <span>Subtitles</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("transitions")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === "transitions" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Transitions</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("metadata")}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === "metadata" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Metadata</span>
            </button>
          </div>

          {/* Subtitles Tab */}
          {activeTab === "subtitles" && (
            <Card className="border-zinc-800 bg-zinc-900/60 space-y-4 p-5">
              <div>
                <CardTitle className="text-sm">Animated Subtitle Presets</CardTitle>
                <CardDescription className="text-xs">
                  Phrase-aware chunking with word-level animated karaoke.
                </CardDescription>
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-2 gap-2">
                {presetsData?.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      const newStyle: SubtitleStyle = {
                        ...styleConfig,
                        ...preset.style,
                        fontSizePx: preset.style.fontSizePx || preset.style.fontSize || 38,
                        preset: preset.id,
                        animation: preset.style.animation,
                      };
                      setStyleConfig(newStyle);
                      updateSubtitlesMutation.mutate(newStyle);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      styleConfig.preset === preset.id
                        ? "border-red-500 bg-red-950/20 text-white"
                        : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 text-zinc-300"
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{preset.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">{preset.description}</div>
                  </button>
                ))}
              </div>

              {/* Animation Selector */}
              <div className="space-y-2 pt-2 border-t border-zinc-800 text-xs">
                <label className="text-zinc-300 font-medium block">Subtitle Entrance Animation</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.values(SubtitleAnimation).map((anim) => (
                    <button
                      key={anim}
                      type="button"
                      onClick={() => {
                        const newStyle = { ...styleConfig, animation: anim };
                        setStyleConfig(newStyle);
                        updateSubtitlesMutation.mutate(newStyle);
                      }}
                      className={`py-1 px-1.5 rounded text-[11px] truncate border ${
                        styleConfig.animation === anim
                          ? "border-red-500 bg-red-950/30 text-white font-bold"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {anim}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max Words per Chunk */}
              <div className="space-y-2 pt-2 border-t border-zinc-800 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-300 font-medium">Words per chunk</span>
                  <span className="text-zinc-400 font-mono">{styleConfig.maxWordsPerChunk} words</span>
                </div>
                <Slider
                  value={[styleConfig.maxWordsPerChunk]}
                  min={1}
                  max={8}
                  step={1}
                  onValueChange={([val]) => {
                    const newStyle = { ...styleConfig, maxWordsPerChunk: val ?? 4 };
                    setStyleConfig(newStyle);
                    updateSubtitlesMutation.mutate(newStyle);
                  }}
                />
              </div>

              {/* Hook Overlay Text Input */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-800 text-xs">
                <label className="text-zinc-300 font-medium block">Hook Title Overlay (first 2.5s)</label>
                <Input
                  value={hookOverlayText}
                  onChange={(e) => setHookOverlayText(e.target.value)}
                  placeholder="Catchy hook title for first 2.5 seconds..."
                  className="h-8 text-xs bg-zinc-950 border-zinc-800"
                />
              </div>

              {/* Toggles: Uppercase */}
              <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-xs">
                <span className="text-zinc-300">Force Uppercase</span>
                <input
                  type="checkbox"
                  checked={styleConfig.uppercase}
                  onChange={(e) => {
                    const newStyle = { ...styleConfig, uppercase: e.target.checked };
                    setStyleConfig(newStyle);
                    updateSubtitlesMutation.mutate(newStyle);
                  }}
                  className="rounded border-zinc-800 text-red-600 focus:ring-0"
                />
              </div>
            </Card>
          )}

          {/* Transitions Tab */}
          {activeTab === "transitions" && (
            <Card className="border-zinc-800 bg-zinc-900/60 space-y-4 p-5">
              <div>
                <CardTitle className="text-sm">Video Transitions & Audio Polish</CardTitle>
                <CardDescription className="text-xs">
                  Cinematic entrance/exit transitions and speech optimization.
                </CardDescription>
              </div>

              {/* Transition Selector */}
              <div className="space-y-2 text-xs">
                <label className="text-zinc-300 font-medium block">Transition Effect</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(ShortTransition).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTransition(t)}
                      className={`p-2.5 rounded-lg border text-left ${
                        transition === t
                          ? "border-red-500 bg-red-950/20 text-white font-bold"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <div className="text-xs font-semibold">{t}</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {t === "FADE"
                          ? "Smooth 0.25s video & audio fade"
                          : t === "ZOOM_PUNCH"
                          ? "0-0.4s dynamic hook punch-in"
                          : t === "CROSSFADE"
                          ? "Crossfade between segments"
                          : "Hard cut without effect"}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Silence Trimming Toggle */}
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-cyan-400" />
                    <div>
                      <span className="font-semibold text-white block">Silence Trimming Jump Cuts</span>
                      <span className="text-[10px] text-zinc-400">Remove pauses &gt; 450ms while keeping breath</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={trimSilence}
                    onChange={(e) => setTrimSilence(e.target.checked)}
                    className="rounded border-zinc-800 text-red-600 focus:ring-0"
                  />
                </div>
              </div>
            </Card>
          )}

          {/* Metadata Tab */}
          {activeTab === "metadata" && (
            <Card className="border-zinc-800 bg-zinc-900/60 space-y-4 p-5">
              <div>
                <CardTitle className="text-sm">YouTube Short Metadata</CardTitle>
                <CardDescription className="text-xs">
                  Edit title, description, and hashtags for YouTube publishing.
                </CardDescription>
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-zinc-300 font-medium block">Title</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={100}
                  className="bg-zinc-950 border-zinc-800 text-xs"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-zinc-300 font-medium block">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className="w-full rounded-md bg-zinc-950 border border-zinc-800 p-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-zinc-300 font-medium block">Hashtags</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 text-xs flex items-center gap-1"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => setHashtags(hashtags.filter((t) => t !== tag))}
                        className="text-zinc-500 hover:text-white"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="Add tag (e.g. #shorts)"
                    className="h-8 text-xs bg-zinc-950 border-zinc-800"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const clean = tagInput.trim().replace(/^#/, "");
                      if (clean && !hashtags.includes(`#${clean}`)) {
                        setHashtags([...hashtags, `#${clean}`]);
                        setTagInput("");
                      }
                    }}
                    className="h-8 text-xs"
                  >
                    Add
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Publish Dialog */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="max-w-md border-zinc-800 bg-zinc-900 text-white">
          <DialogHeader>
            <DialogTitle>Publish to YouTube</DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Upload this Short directly to your connected YouTube channel.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800">
              <span className="text-zinc-400 block mb-1">Target Channel:</span>
              <span className="font-semibold text-white">
                {ytData?.account?.channelTitle || "Default Connected Channel"}
              </span>
            </div>
            <div className="text-zinc-400">
              The short will be published as an unlisted/public video depending on channel preferences.
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setUploadModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={async () => {
                try {
                  await apiClient.post(`/api/shorts/${id}/upload`);
                  setUploadModalOpen(false);
                  setStatusMessage({ type: "success", text: "Upload dispatched to background queue!" });
                } catch (err: unknown) {
                  setStatusMessage({ type: "error", text: err instanceof Error ? err.message : "Upload failed" });
                }
              }}
            >
              Confirm Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
