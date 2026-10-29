import * as React from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Video,
  Trash2,
  ExternalLink,
  PlusCircle,
  Activity,
  Layers,
} from "lucide-react";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Button } from "../../components/ui/button.js";
import { Input } from "../../components/ui/input.js";
import { Badge } from "../../components/ui/badge.js";
import { Skeleton } from "../../components/ui/skeleton.js";
import { Card, CardContent } from "../../components/ui/card.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../../components/ui/dialog.js";
import { formatDate, formatDuration } from "../../lib/utils.js";
import type { SourceVideoDTO } from "@youtube-short/shared";

export function VideoListPage() {
  const [search, setSearch] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState<string>("ALL");
  const [deleteTargetId, setDeleteTargetId] = React.useState<string | null>(null);

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ items: SourceVideoDTO[]; nextCursor: string | null }>({
    queryKey: queryKeys.sourceVideos.list({
      ...(search ? { q: search } : {}),
      ...(selectedStatus !== "ALL" ? { status: selectedStatus } : {}),
    }),
    queryFn: () =>
      apiClient.get<{ items: SourceVideoDTO[]; nextCursor: string | null }>("/api/source-videos", {
        query: {
          limit: 20,
          ...(search ? { q: search } : {}),
          ...(selectedStatus !== "ALL" ? { status: selectedStatus } : {}),
        },
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/api/source-videos/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sourceVideos.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats() });
      setDeleteTargetId(null);
    },
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Source Videos Library</h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Manage your submitted long videos, review transcripts, and access generated shorts.
          </p>
        </div>
        <Link to="/submit">
          <Button className="bg-red-600 hover:bg-red-700 text-white gap-2 shadow-md">
            <PlusCircle className="h-4 w-4" />
            <span>Process New Video</span>
          </Button>
        </Link>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500 pointer-events-none" />
          <Input
            placeholder="Search by video title or YouTube URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-zinc-900 border-zinc-700"
          />
        </div>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter videos by status"
          className="h-9 px-3 rounded-md border border-zinc-700 bg-zinc-900 text-sm text-zinc-200 focus:outline-none focus:ring-1 focus:ring-red-500 cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="DOWNLOADING">Downloading</option>
          <option value="TRANSCRIBING">Transcribing</option>
          <option value="ANALYZING">Analyzing</option>
          <option value="READY_FOR_REVIEW">Ready for Review</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      {/* Video Items List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : data?.items && data.items.length > 0 ? (
        <div className="space-y-3">
          {data.items.map((video) => (
            <Card
              key={video.id}
              className="border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700 transition-colors"
            >
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="h-12 w-12 rounded-lg bg-zinc-800 border border-zinc-700/60 flex items-center justify-center shrink-0">
                    <Video className="h-6 w-6 text-zinc-400" />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-white truncate max-w-lg">
                      {video.title || video.youtubeUrl}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                      <span>Submitted {formatDate(video.createdAt)}</span>
                      {video.duration && <span>• Duration: {formatDuration(video.duration)}</span>}
                      <span>• ID: {video.id.slice(0, 8)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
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
                    <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                      <Activity className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Pipeline</span>
                    </Button>
                  </Link>

                  <Link to={`/videos/${video.id}/candidates`}>
                    <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                      <Layers className="h-3.5 w-3.5 text-zinc-400" />
                      <span>Candidates</span>
                    </Button>
                  </Link>

                  <a
                    href={video.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-zinc-500 hover:text-zinc-300 p-1.5"
                    title="Open on YouTube"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-zinc-500 hover:text-red-400"
                    onClick={() => setDeleteTargetId(video.id)}
                    title="Delete Video"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="border-dashed border-zinc-800 bg-zinc-900/20 py-16 text-center">
          <CardContent className="space-y-3">
            <Video className="mx-auto h-8 w-8 text-zinc-600" />
            <h3 className="text-base font-semibold text-zinc-300">No videos match your criteria</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Try adjusting your search terms or filter selection.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTargetId} onOpenChange={(open) => !open && setDeleteTargetId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Source Video</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this video? All generated short candidates, subtitle tracks, and temporary processing files will be removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteTargetId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTargetId && deleteMutation.mutate(deleteTargetId)}
              isLoading={deleteMutation.isPending}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
