import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Video, ShieldCheck, ArrowRight, AlertCircle, Sparkles } from "lucide-react";
import { YoutubeIcon } from "../../components/icons/YoutubeIcon.js";
import { apiClient } from "../../lib/api-client.js";
import { Button } from "../../components/ui/button.js";
import { Input } from "../../components/ui/input.js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card.js";
import type { SourceVideoDTO } from "@youtube-short/shared";

export function VideoSubmitForm() {
  const [youtubeUrl, setYoutubeUrl] = React.useState("");
  const [ownershipConfirmed, setOwnershipConfirmed] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const navigate = useNavigate();

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ id?: string; sourceVideo?: { id: string } }>("/api/source-videos", {
        youtubeUrl,
        ownershipConfirmed: true,
      });
      return res;
    },
    onSuccess: (data) => {
      const videoId = data?.sourceVideo?.id || data?.id;
      if (videoId) {
        navigate(`/videos/${videoId}/tracker`);
      } else {
        navigate("/videos");
      }
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Failed to submit video.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!ownershipConfirmed) {
      setError("Please confirm ownership or authorization for this video before processing.");
      return;
    }

    submitMutation.mutate();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Generate YouTube Shorts</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Paste any YouTube URL. Our pipeline will automatically download, transcribe with Whisper, extract 9-metric viral hooks, generate karaoke subtitles, and crop 9:16 vertical video.
        </p>
      </div>

      <Card className="border-zinc-800 bg-zinc-900/80 shadow-xl">
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <div className="flex items-center gap-2 text-red-500 font-semibold text-sm">
              <YoutubeIcon className="h-5 w-5" />
              <span>YouTube Video Source</span>
            </div>
            <CardTitle className="text-xl">Submit Video for Processing</CardTitle>
            <CardDescription>
              We recommend long-form videos (5 to 60 minutes) with clear speech for optimal short candidate selection.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-900/60 bg-red-950/60 p-3 text-sm text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                YouTube URL
              </label>
              <div className="relative">
                <Input
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  className="pl-10 h-11 text-base bg-zinc-950 border-zinc-700"
                  required
                  data-testid="youtube-url-input"
                />
                <YoutubeIcon className="absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500 pointer-events-none" />
              </div>
              <p className="text-xs text-zinc-400">
                Example: <button type="button" onClick={() => setYoutubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")} className="text-red-400 hover:underline">Use Sample URL</button>
              </p>
            </div>

            {/* Pipeline Stage Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/80 text-xs text-zinc-300">
              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>AI Hook Detection</span>
                </div>
                <p className="text-zinc-400 text-[11px]">
                  Evaluates 9 engagement dimensions including hook strength & curiosity.
                </p>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Video className="h-3.5 w-3.5 text-blue-400" />
                  <span>Smart 9:16 Crop</span>
                </div>
                <p className="text-zinc-400 text-[11px]">
                  Re-frames landscape video to vertical Short dimensions with hardware FFmpeg.
                </p>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Animated Subtitles</span>
                </div>
                <p className="text-zinc-400 text-[11px]">
                  Word-level timing generates vibrant karaoke animations in real time.
                </p>
              </div>
            </div>

            {/* Ownership Confirmation Checkbox */}
            <div className="flex items-start gap-3 p-4 rounded-xl border border-zinc-800 bg-zinc-950/40">
              <input
                type="checkbox"
                id="ownership"
                checked={ownershipConfirmed}
                onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-red-600 focus:ring-red-500 cursor-pointer"
                required
                data-testid="ownership-checkbox"
              />
              <label htmlFor="ownership" className="text-xs text-zinc-300 leading-relaxed cursor-pointer select-none">
                <span className="font-semibold text-white block">Content Ownership Confirmation</span>
                I confirm that I am the owner of this video or hold all necessary rights and licenses to download, process, and publish derivatives from this content.
              </label>
            </div>
          </CardContent>

          <CardFooter className="flex justify-between items-center border-t border-zinc-800 pt-6">
            <span className="text-xs text-zinc-400">Processing typically takes 1-2 minutes</span>
            <Button
              type="submit"
              className="bg-red-600 hover:bg-red-700 text-white gap-2 px-6 h-10 shadow-lg shadow-red-600/20"
              isLoading={submitMutation.isPending}
              data-testid="submit-video-button"
            >
              <span>Start Processing Pipeline</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
