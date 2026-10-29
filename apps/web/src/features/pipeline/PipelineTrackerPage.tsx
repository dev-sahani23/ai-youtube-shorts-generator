
import * as React from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  StopCircle,
  FileText,
  Sparkles,
  Layers,
  ArrowRight,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { useJobEvents } from "../../lib/sse.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/card.js";
import { Button } from "../../components/ui/button.js";
import { Badge } from "../../components/ui/badge.js";
import { Progress } from "../../components/ui/progress.js";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs.js";
import { formatDuration } from "../../lib/utils.js";
import type {
  SourceVideoDTO,
  ProcessingJobDTO,
  TranscriptSegmentDTO,
  ProcessingStatus,
} from "@youtube-short/shared";

const PIPELINE_STAGES = [
  { key: "DOWNLOADING", label: "Download", desc: "Fetch high-res MP4 via yt-dlp" },
  { key: "EXTRACTING_AUDIO", label: "Extract Audio", desc: "Extract 16kHz WAV track" },
  { key: "TRANSCRIBING", label: "Whisper AI", desc: "Word-level speech transcription" },
  { key: "ANALYZING", label: "Hook Analysis", desc: "Evaluate 9 viral retention dimensions" },
  { key: "SELECTING_CLIPS", label: "Rank & Slice", desc: "Pick top high-scoring segments" },
  { key: "GENERATING_SUBTITLES", label: "Subtitles", desc: "Compile styled karaoke ASS & SRT" },
  { key: "RENDERING", label: "FFmpeg Render", desc: "9:16 vertical crop & subtitle burn" },
] as const;

export function PipelineTrackerPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const isValidId = Boolean(id && id !== "undefined");

  // SSE Realtime stream
  const { latestEvent, isConnected } = useJobEvents(isValidId ? id : undefined);

  // Poll source video
  const { data: rawVideo } = useQuery<{ sourceVideo?: SourceVideoDTO } | SourceVideoDTO>({
    queryKey: queryKeys.sourceVideos.detail(id ?? "none"),
    queryFn: () => apiClient.get<{ sourceVideo?: SourceVideoDTO } | SourceVideoDTO>(`/api/source-videos/${id}`),
    enabled: isValidId,
    refetchInterval: (query) => {
      const v = (query.state.data as any)?.sourceVideo ?? query.state.data;
      const status = v?.status;
      return status === "READY_FOR_REVIEW" || status === "FAILED" ? false : 3000;
    },
  });
  const video: SourceVideoDTO | undefined = (rawVideo as any)?.sourceVideo ?? (rawVideo as SourceVideoDTO | undefined);

  // Current job
  const { data: rawJob } = useQuery<{ job?: ProcessingJobDTO } | ProcessingJobDTO>({
    queryKey: queryKeys.sourceVideos.job(id ?? "none"),
    queryFn: () => apiClient.get<{ job?: ProcessingJobDTO } | ProcessingJobDTO>(`/api/source-videos/${id}/jobs`),
    enabled: isValidId,
    refetchInterval: 3000,
  });
  const job: ProcessingJobDTO | undefined = (rawJob as any)?.job ?? (rawJob as ProcessingJobDTO | undefined);

  // Transcript segments
  const { data: transcript } = useQuery<{
    transcript: { language: string; segments: TranscriptSegmentDTO[] } | null;
  }>({
    queryKey: queryKeys.sourceVideos.transcript(id ?? "none"),
    queryFn: () =>
      apiClient.get<{ transcript: { language: string; segments: TranscriptSegmentDTO[] } | null }>(
        `/api/source-videos/${id}/transcript`
      ),
    enabled: isValidId,
  });

  // Generated shorts
  const { data: shortsData } = useQuery<{ shorts?: Array<{ id: string; title: string }>; items?: Array<{ id: string; title: string }> }>({
    queryKey: queryKeys.sourceVideos.shorts(id ?? "none"),
    queryFn: () => apiClient.get<{ shorts?: Array<{ id: string; title: string }>; items?: Array<{ id: string; title: string }> }>(`/api/source-videos/${id}/shorts`),
    enabled: isValidId && video?.status === "READY_FOR_REVIEW",
  });

  const availableShort = shortsData?.shorts?.[0] || shortsData?.items?.[0];

  // Retry mutation
  const retryMutation = useMutation({
    mutationFn: async () => {
      if (!job) return;
      await apiClient.post(`/api/source-videos/${id}/jobs/${job.id}/retry`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sourceVideos.all() });
    },
  });

  // Cancel mutation
  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!job) return;
      await apiClient.post(`/api/source-videos/${id}/jobs/${job.id}/cancel`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sourceVideos.all() });
    },
  });

  // Calculate current stage progress
  const currentStatus = (latestEvent?.type === "stage" ? latestEvent.stage : video?.status) as ProcessingStatus | undefined;
  const isComplete = currentStatus === "READY_FOR_REVIEW";
  const isFailed = currentStatus === "FAILED";

  const getStageIndex = (status: string | undefined): number => {
    switch (status) {
      case "SUBMITTED":
        return 0;
      case "DOWNLOADING":
        return 0;
      case "EXTRACTING_AUDIO":
        return 1;
      case "TRANSCRIBING":
        return 2;
      case "ANALYZING":
        return 3;
      case "SELECTING_CLIPS":
        return 4;
      case "GENERATING_SUBTITLES":
        return 5;
      case "RENDERING":
        return 6;
      case "READY_FOR_REVIEW":
        return 7;
      default:
        return 0;
    }
  };

  const activeStageIdx = getStageIndex(currentStatus);
  const progressPercent = isComplete
    ? 100
    : latestEvent?.type === "stage" || latestEvent?.type === "progress"
    ? latestEvent.progress
    : job?.progress ?? (activeStageIdx / PIPELINE_STAGES.length) * 100;

  // Transcript Virtualizer
  const segments = transcript?.transcript?.segments || [];
  const parentRef = React.useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: segments.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });

  if (!isValidId) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-4 rounded-full bg-amber-500/10 text-amber-500 w-fit mx-auto">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-semibold text-white">No Video Specified</h2>
        <p className="text-zinc-400 text-sm">
          Please select a video from your library or submit a new YouTube URL to track processing.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link to="/submit">
            <Button>Submit Video</Button>
          </Link>
          <Link to="/videos">
            <Button variant="outline">Browse Videos</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">Pipeline Execution Tracker</h1>
            <Badge variant={isConnected ? "success" : "outline"} className="gap-1 py-0.5 text-[10px]">
              {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>{isConnected ? "Live SSE Connected" : "Connecting..."}</span>
            </Badge>
          </div>
          <p className="text-sm text-zinc-400 mt-1 truncate max-w-xl">
            {video?.title || video?.youtubeUrl || "Processing YouTube video..."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isFailed && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => retryMutation.mutate()}
              isLoading={retryMutation.isPending}
              className="gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Pipeline</span>
            </Button>
          )}

          {!isComplete && !isFailed && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => cancelMutation.mutate()}
              isLoading={cancelMutation.isPending}
              className="gap-1.5"
            >
              <StopCircle className="h-3.5 w-3.5" />
              <span>Cancel Job</span>
            </Button>
          )}

          {isComplete && (
            <div className="flex items-center gap-2">
              <Link to={`/videos/${id}/candidates`}>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  <span>Candidates</span>
                </Button>
              </Link>

              {availableShort && (
                <Link to={`/shorts/${availableShort.id}/edit`}>
                  <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white gap-1.5 shadow-md">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Open Short Editor</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Progress Stepper Card */}
      <Card className="border-zinc-800 bg-zinc-900/90 shadow-xl overflow-hidden" data-testid="pipeline-stepper">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base text-zinc-200">Processing Stages (7 Steps)</CardTitle>
              <CardDescription>
                {(latestEvent && "message" in latestEvent ? latestEvent.message : undefined) ||
                  (isComplete
                    ? "Pipeline completed successfully. Vertical short is rendered and ready."
                    : isFailed
                    ? `Execution failed: ${job?.error || "Unknown error"}`
                    : `Currently executing stage: ${PIPELINE_STAGES[activeStageIdx]?.label ?? "Processing"}`)}
              </CardDescription>
            </div>
            <div className="text-right">
              <span className="text-2xl font-extrabold text-white">{Math.round(progressPercent)}%</span>
            </div>
          </div>
          <Progress value={progressPercent} className="mt-3 h-2.5" />
        </CardHeader>

        <CardContent>
          {/* Stepper Timeline */}
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2 pt-2">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isPast = activeStageIdx > idx || isComplete;
              const isCurrent = activeStageIdx === idx && !isComplete && !isFailed;
              const hasFailed = isFailed && activeStageIdx === idx;

              return (
                <div
                  key={stage.key}
                  className={`p-3 rounded-lg border transition-all ${
                    isPast
                      ? "border-emerald-800/40 bg-emerald-950/20 text-emerald-300"
                      : isCurrent
                      ? "border-red-600/60 bg-red-950/20 text-white ring-1 ring-red-500/50"
                      : hasFailed
                      ? "border-red-800/60 bg-red-950/40 text-red-300"
                      : "border-zinc-800/60 bg-zinc-950/30 text-zinc-500"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono font-semibold uppercase">Step {idx + 1}</span>
                    {isPast ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : isCurrent ? (
                      <div className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                    ) : hasFailed ? (
                      <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                    ) : null}
                  </div>
                  <div className="text-xs font-semibold truncate">{stage.label}</div>
                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">{stage.desc}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Tabs Section: Live Logs & Virtualized Transcript */}
      <Tabs defaultValue="transcript" className="w-full">
        <TabsList className="bg-zinc-900 border border-zinc-800">
          <TabsTrigger value="transcript" className="gap-2">
            <FileText className="h-3.5 w-3.5" />
            <span>Transcript ({segments.length} Segments)</span>
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-2">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Live Pipeline Events</span>
          </TabsTrigger>
        </TabsList>

        {/* Virtualized Transcript */}
        <TabsContent value="transcript" className="mt-4">
          <Card className="border-zinc-800 bg-zinc-900/60">
            <CardHeader className="py-3 px-4 border-b border-zinc-800">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Whisper Word-Level Timestamps</span>
                <span>Language: {transcript?.transcript?.language || "en"}</span>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {segments.length > 0 ? (
                <div ref={parentRef} className="h-80 overflow-y-auto p-4 divide-y divide-zinc-800/50">
                  <div
                    style={{
                      height: `${rowVirtualizer.getTotalSize()}px`,
                      width: "100%",
                      position: "relative",
                    }}
                  >
                    {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                      const seg = segments[virtualRow.index];
                      if (!seg) return null;
                      return (
                        <div
                          key={virtualRow.index}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: `${virtualRow.size}px`,
                            transform: `translateY(${virtualRow.start}px)`,
                          }}
                          className="flex items-start gap-4 py-2 text-sm text-zinc-200"
                        >
                          <span className="font-mono text-xs text-red-400 shrink-0 select-none pt-0.5">
                            [{formatDuration(seg.startTime)} - {formatDuration(seg.endTime)}]
                          </span>
                          <span className="leading-relaxed select-text">{seg.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-zinc-500">
                  Transcript will appear once audio transcription finishes.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Live Logs */}
        <TabsContent value="logs" className="mt-4">
          <Card className="border-zinc-800 bg-zinc-950 font-mono text-xs p-4 rounded-xl space-y-2 h-72 overflow-y-auto text-zinc-300">
            <div className="text-zinc-500">[System] Event listener attached. Ready for pipeline telemetry.</div>
            {latestEvent && (
              <div className="space-y-1">
                <div className="text-emerald-400">
                  [{latestEvent.timestamp.slice(11, 19)}] TYPE: {latestEvent.type.toUpperCase()}
                </div>
                {"stage" in latestEvent && (
                  <div className="text-zinc-300 pl-4">
                    Stage: {latestEvent.stage} | Progress: {latestEvent.progress}%
                  </div>
                )}
                {"message" in latestEvent && latestEvent.message ? (
                  <div className="text-zinc-400 pl-4">{latestEvent.message}</div>
                ) : null}
              </div>
            )}
            {job?.error && <div className="text-red-400">[Error] {job.error}</div>}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
