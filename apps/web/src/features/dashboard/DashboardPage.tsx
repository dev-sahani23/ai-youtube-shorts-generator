import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Film,
  Video,
  CheckCircle,
  Clock,
  ArrowRight,
  PlusCircle,
  Sparkles,
} from "lucide-react";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/card.js";
import { Button } from "../../components/ui/button.js";
import { Badge } from "../../components/ui/badge.js";
import { Skeleton } from "../../components/ui/skeleton.js";
import { formatDate } from "../../lib/utils.js";
import type { DashboardStatsDTO, SourceVideoDTO } from "@youtube-short/shared";

export function DashboardPage() {
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStatsDTO>({
    queryKey: queryKeys.dashboard.stats(),
    queryFn: () => apiClient.get<DashboardStatsDTO>("/api/dashboard/stats"),
  });

  const { data: videosData, isLoading: videosLoading } = useQuery<{
    items: SourceVideoDTO[];
  }>({
    queryKey: queryKeys.sourceVideos.list({ limit: 5 }),
    queryFn: () =>
      apiClient.get<{ items: SourceVideoDTO[] }>("/api/source-videos", {
        query: { limit: 5 },
      }),
  });

  const statCards = [
    {
      title: "Source Videos",
      value: stats?.totalVideos ?? 0,
      description: "Submitted for processing",
      icon: Film,
      color: "text-blue-400",
    },
    {
      title: "Generated Shorts",
      value: stats?.totalShorts ?? 0,
      description: "Ready for review & editing",
      icon: Sparkles,
      color: "text-amber-400",
    },
    {
      title: "Published to YouTube",
      value: stats?.publishedShorts ?? 0,
      description: "Live on connected channel",
      icon: CheckCircle,
      color: "text-emerald-400",
    },
    {
      title: "Compute Quota Used",
      value: `${stats?.quotaEstimatePercent ?? 0}%`,
      description: "Estimated monthly usage",
      icon: Clock,
      color: "text-purple-400",
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8" data-testid="dashboard-container">
      {/* Welcome Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Dashboard Overview</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Transform your long videos into viral, high-retention YouTube Shorts with AI.
          </p>
        </div>
        <Link to="/submit">
          <Button className="bg-red-600 hover:bg-red-700 text-white gap-2 shadow-lg shadow-red-600/20">
            <PlusCircle className="h-4 w-4" />
            <span>Generate New Short</span>
          </Button>
        </Link>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((c, i) => (
          <Card key={i} className="border-zinc-800/80 bg-zinc-900/60">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                {c.title}
              </CardTitle>
              <c.icon className={`h-4 w-4 ${c.color}`} />
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold text-white">{c.value}</div>
              )}
              <p className="text-xs text-zinc-400 mt-1">{c.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent Videos Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Recent Source Videos</h2>
            <p className="text-xs text-zinc-400">Track extraction and short candidate progress</p>
          </div>
          <Link to="/videos" className="text-xs text-red-400 hover:underline flex items-center gap-1">
            <span>View all library</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {videosLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : videosData?.items && videosData.items.length > 0 ? (
          <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800/80 bg-zinc-900/40 overflow-hidden">
            {videosData.items.map((video) => (
              <div
                key={video.id}
                className="p-4 flex items-center justify-between hover:bg-zinc-800/30 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0 pr-4">
                  <div className="h-10 w-10 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0 border border-zinc-700/50">
                    <Video className="h-5 w-5 text-zinc-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate max-w-md">
                      {video.title || video.youtubeUrl}
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      Submitted on {formatDate(video.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <Badge
                    variant={
                      video.status === "READY_FOR_REVIEW"
                        ? "success"
                        : video.status === "FAILED"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {video.status.replace(/_/g, " ")}
                  </Badge>

                  <Link to={`/videos/${video.id}/tracker`}>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                      <span>Pipeline</span>
                      <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-zinc-800 bg-zinc-900/20 py-12 text-center">
            <CardContent className="space-y-3">
              <Film className="mx-auto h-8 w-8 text-zinc-600" />
              <CardTitle className="text-base text-zinc-300">No videos submitted yet</CardTitle>
              <CardDescription className="max-w-sm mx-auto text-zinc-400">
                Paste any YouTube URL to have our AI pipeline detect viral hooks, transcribe speech, and render vertical shorts.
              </CardDescription>
              <Link to="/submit" className="inline-block pt-2">
                <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white gap-2">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Submit First Video</span>
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
