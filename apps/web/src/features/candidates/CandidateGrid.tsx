import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  ArrowRight,
  Plus,
  Flame,
  Activity,
  CheckCircle,
} from "lucide-react";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../../components/ui/card.js";
import { Button } from "../../components/ui/button.js";
import { Badge } from "../../components/ui/badge.js";
import { Progress } from "../../components/ui/progress.js";
import { Skeleton } from "../../components/ui/skeleton.js";
import { formatDuration } from "../../lib/utils.js";
import type { ClipCandidateDTO, GeneratedShortDTO } from "@youtube-short/shared";

export function CandidateGrid() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ candidates?: ClipCandidateDTO[]; items?: ClipCandidateDTO[] }>({
    queryKey: queryKeys.sourceVideos.candidates(id!),
    queryFn: () => apiClient.get<{ candidates?: ClipCandidateDTO[]; items?: ClipCandidateDTO[] }>(`/api/source-videos/${id}/candidates`),
    enabled: !!id,
  });

  const candidatesList = data?.candidates ?? data?.items ?? [];

  const promoteMutation = useMutation({
    mutationFn: async (candidateId: string) => {
      const res = await apiClient.post<{ id?: string; short?: { id: string } }>(
        `/api/source-videos/${id}/candidates/${candidateId}/promote`
      );
      return res;
    },
    onSuccess: (res: any) => {
      const shortId = res?.short?.id || res?.id;
      if (shortId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.sourceVideos.shorts(id!) });
        navigate(`/shorts/${shortId}/edit`);
      }
    },
  });

  const metricsList = [
    { key: "hookStrength", label: "Hook Strength", color: "text-red-400" },
    { key: "retentionPotential", label: "Retention", color: "text-amber-400" },
    { key: "standaloneContext", label: "Context", color: "text-blue-400" },
    { key: "informationDensity", label: "Density", color: "text-purple-400" },
    { key: "entertainmentValue", label: "Entertainment", color: "text-emerald-400" },
    { key: "emotionalImpact", label: "Emotion", color: "text-pink-400" },
    { key: "curiositySurprise", label: "Curiosity", color: "text-sky-400" },
    { key: "clarity", label: "Clarity", color: "text-teal-400" },
    { key: "completeness", label: "Completeness", color: "text-indigo-400" },
  ] as const;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">Viral Short Candidates</h1>
            <Badge variant="purple" className="gap-1 py-0.5 text-xs">
              <Sparkles className="h-3 w-3" />
              <span>9-Metric AI Scored</span>
            </Badge>
          </div>
          <p className="text-sm text-zinc-400 mt-1">
            Ranked by composite virality score. Promote any candidate to customize and render a vertical Short.
          </p>
        </div>

        <Link to={`/videos/${id}/tracker`}>
          <Button variant="outline" size="sm" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            <span>View Pipeline</span>
          </Button>
        </Link>
      </div>

      {/* Grid of Candidates */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-96 w-full rounded-xl" />
          ))}
        </div>
      ) : candidatesList.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {candidatesList.map((candidate, idx) => {
            const duration = Math.round(candidate.endTime - candidate.startTime);

            return (
              <Card
                key={candidate.id}
                className="border-zinc-800 bg-zinc-900/70 hover:border-zinc-700 transition-all flex flex-col justify-between shadow-lg"
                data-testid="candidate-card"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600/20 text-xs font-bold text-red-400 border border-red-500/30">
                        #{candidate.rank || idx + 1}
                      </span>
                      {candidate.selected && (
                        <Badge variant="success" className="text-[10px] gap-1">
                          <CheckCircle className="h-3 w-3" />
                          <span>Auto-Selected</span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-800 border border-zinc-700 text-xs font-bold text-amber-400">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      <span>{candidate.overallScore.toFixed(1)} / 10</span>
                    </div>
                  </div>

                  <div className="text-xs text-zinc-400 mt-2 font-mono">
                    Time: {formatDuration(candidate.startTime)} - {formatDuration(candidate.endTime)} ({duration}s)
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Transcript quote */}
                  <div className="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-xs text-zinc-200 italic line-clamp-3 leading-relaxed">
                    &ldquo;{candidate.transcriptText}&rdquo;
                  </div>

                  {/* Reasoning */}
                  {candidate.reasoning && (
                    <div className="text-xs text-zinc-400 leading-relaxed">
                      <span className="font-semibold text-zinc-300 block">AI Reasoning:</span>
                      {candidate.reasoning}
                    </div>
                  )}

                  {/* 9 Dimensions Breakdown */}
                  <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                    <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                      Evaluation Breakdown
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                      {metricsList.map((m) => {
                        const val = (candidate as unknown as Record<string, number>)[m.key] ?? 5;
                        return (
                          <div key={m.key} className="space-y-0.5">
                            <div className="flex justify-between text-zinc-400">
                              <span className="truncate">{m.label}</span>
                              <span className={`font-semibold ${m.color}`}>{val.toFixed(1)}</span>
                            </div>
                            <Progress value={val * 10} className="h-1 bg-zinc-800" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="pt-3 border-t border-zinc-800">
                  <Button
                    className="w-full bg-red-600 hover:bg-red-700 text-white gap-2 text-xs"
                    onClick={() => promoteMutation.mutate(candidate.id)}
                    isLoading={promoteMutation.isPending}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Promote & Edit Short</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-auto" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="border-dashed border-zinc-800 bg-zinc-900/20 py-16 text-center">
          <CardContent className="space-y-3">
            <Sparkles className="mx-auto h-8 w-8 text-zinc-600" />
            <CardTitle className="text-base text-zinc-300">No candidates available yet</CardTitle>
            <CardDescription className="max-w-sm mx-auto text-zinc-500">
              Wait for the analysis stage in the pipeline to finish evaluating candidate segments.
            </CardDescription>
            <Link to={`/videos/${id}/tracker`}>
              <Button size="sm" variant="outline" className="mt-2">
                Check Pipeline Tracker
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
