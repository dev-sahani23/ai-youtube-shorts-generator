import * as React from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  ArrowRight,
  Flame,
  Activity,
  CheckCircle,
  HelpCircle,
  Clock,
  Layers,
} from "lucide-react";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Card, CardContent, CardHeader, CardFooter } from "../../components/ui/card.js";
import { Button } from "../../components/ui/button.js";
import { Badge } from "../../components/ui/badge.js";
import { Progress } from "../../components/ui/progress.js";
import { Skeleton } from "../../components/ui/skeleton.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../components/ui/dialog.js";
import { formatDuration } from "../../lib/utils.js";
import type { ClipCandidateDTO } from "@youtube-short/shared";

export function CandidateGrid() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activeWhyCandidate, setActiveWhyCandidate] = React.useState<ClipCandidateDTO | null>(null);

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
    { key: "completeness", label: "Completeness", color: "text-indigo-400" },
    { key: "standaloneContext", label: "Context", color: "text-blue-400" },
    { key: "informationDensity", label: "Density", color: "text-purple-400" },
    { key: "entertainmentValue", label: "Entertainment", color: "text-emerald-400" },
    { key: "emotionalImpact", label: "Emotion", color: "text-pink-400" },
    { key: "curiositySurprise", label: "Curiosity", color: "text-sky-400" },
    { key: "clarity", label: "Clarity", color: "text-teal-400" },
  ] as const;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">Adaptive Short Candidates</h1>
            <Badge variant="purple" className="gap-1 py-0.5 text-xs">
              <Sparkles className="h-3 w-3" />
              <span>Adaptive-Length AI</span>
            </Badge>
          </div>
          <p className="text-sm text-zinc-400 mt-1">
            Moments selected dynamically by the AI so each Short contains exactly one complete setup ➔ payoff narrative arc.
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
            const duration = candidate.durationMs
              ? Math.round(candidate.durationMs / 1000)
              : Math.round(candidate.endTime - candidate.startTime);

            const completenessPct = Math.round(
              (candidate.completenessScore > 0 ? candidate.completenessScore : candidate.completeness / 10) * 100
            );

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
                          <span>Top Pick</span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-800 border border-zinc-700 text-xs font-bold text-amber-400">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      <span>{candidate.overallScore.toFixed(1)} / 10</span>
                    </div>
                  </div>

                  {/* Adaptive duration & complete moment badges */}
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <Badge variant="outline" className="text-xs font-mono gap-1 text-cyan-300 border-cyan-800/60 bg-cyan-950/30">
                      <Clock className="h-3 w-3" />
                      <span>{duration}s</span>
                    </Badge>

                    <Badge variant="outline" className="text-[11px] gap-1 text-emerald-300 border-emerald-800/60 bg-emerald-950/30">
                      <CheckCircle className="h-3 w-3" />
                      <span>{completenessPct}% Complete Arc</span>
                    </Badge>

                    <button
                      type="button"
                      onClick={() => setActiveWhyCandidate(candidate)}
                      className="ml-auto inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors underline decoration-dotted"
                    >
                      <HelpCircle className="h-3 w-3 text-zinc-400" />
                      <span>Why this clip</span>
                    </button>
                  </div>

                  <div className="text-[11px] text-zinc-500 font-mono mt-1">
                    {formatDuration(candidate.startTime)} ➔ {formatDuration(candidate.endTime)}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3.5">
                  {/* Hook text preview */}
                  {candidate.hookText && (
                    <div className="p-2.5 rounded-md bg-amber-950/20 border border-amber-900/40 text-xs text-amber-200/90 font-medium leading-snug">
                      <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold block mb-0.5">Opening Hook:</span>
                      &ldquo;{candidate.hookText}&rdquo;
                    </div>
                  )}

                  {/* Transcript quote */}
                  <div className="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-xs text-zinc-300 italic line-clamp-3 leading-relaxed">
                    &ldquo;{candidate.transcriptText}&rdquo;
                  </div>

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

                <CardFooter className="pt-3 border-t border-zinc-800/80 flex justify-between items-center">
                  <div className="text-[11px] text-zinc-500 flex items-center gap-1 font-mono">
                    <Layers className="h-3 w-3" />
                    <span>Boundaries: {candidate.startBoundary || "SENTENCE"} ➔ {candidate.endBoundary || "SENTENCE"}</span>
                  </div>

                  <Button
                    size="sm"
                    onClick={() => promoteMutation.mutate(candidate.id)}
                    isLoading={promoteMutation.isPending && promoteMutation.variables === candidate.id}
                    className="gap-1.5 bg-red-600 hover:bg-red-700 text-white shadow-md text-xs"
                    data-testid="promote-candidate-btn"
                  >
                    <span>Customize</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="border-zinc-800 bg-zinc-900/50 p-12 text-center">
          <p className="text-zinc-400">No candidates available yet. Please run the analyze pipeline.</p>
        </Card>
      )}

      {/* "Why This Clip" Explanation Dialog */}
      <Dialog open={!!activeWhyCandidate} onOpenChange={(open) => !open && setActiveWhyCandidate(null)}>
        <DialogContent className="max-w-md border-zinc-800 bg-zinc-900 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>Why the AI Selected This Short</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-400">
              Adaptive length reasoning & boundary resolution breakdown
            </DialogDescription>
          </DialogHeader>

          {activeWhyCandidate && (
            <div className="space-y-4 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                <span className="font-semibold text-zinc-300 block">Selection Reason:</span>
                <p className="text-zinc-300 leading-relaxed">
                  {activeWhyCandidate.selectionReason || activeWhyCandidate.reasoning || "Complete setup and punchline resolution without trailing clauses."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400 block text-[10px] uppercase font-bold">Start Boundary</span>
                  <span className="text-sm font-semibold text-emerald-400">{activeWhyCandidate.startBoundary || "SENTENCE"}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400 block text-[10px] uppercase font-bold">End Boundary</span>
                  <span className="text-sm font-semibold text-emerald-400">{activeWhyCandidate.endBoundary || "SENTENCE"}</span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-zinc-400 text-[10px] uppercase font-bold">Completeness Score</span>
                  <span className="text-sm font-bold text-amber-400">
                    {Math.round((activeWhyCandidate.completenessScore > 0 ? activeWhyCandidate.completenessScore : activeWhyCandidate.completeness / 10) * 100)}%
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Measures whether the narrative setup reaches a self-contained resolution without cutting mid-thought.
                </p>
              </div>

              {activeWhyCandidate.topicSummary && (
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400 block text-[10px] uppercase font-bold mb-1">Topic Summary</span>
                  <p className="text-zinc-300 text-xs">{activeWhyCandidate.topicSummary}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
