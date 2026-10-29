import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  AlertTriangle,
  Unlink,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { YoutubeIcon } from "../../components/icons/YoutubeIcon.js";
import { apiClient } from "../../lib/api-client.js";
import { queryKeys } from "../../lib/query-keys.js";
import { Button } from "../../components/ui/button.js";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/card.js";
import { Badge } from "../../components/ui/badge.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../../components/ui/dialog.js";
import { formatDate } from "../../lib/utils.js";
import type { YouTubeAccountDTO } from "@youtube-short/shared";

export function YouTubeAccountPage() {
  const [disconnectModalOpen, setDisconnectModalOpen] = React.useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ account: YouTubeAccountDTO | null }>({
    queryKey: queryKeys.youtube.account(),
    queryFn: () => apiClient.get<{ account: YouTubeAccountDTO | null }>("/api/youtube/account"),
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.get<{ url: string }>("/api/youtube/auth-url");
      return res.url;
    },
    onSuccess: (url) => {
      window.location.href = url;
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      await apiClient.delete("/api/youtube/account");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.youtube.account() });
      setDisconnectModalOpen(false);
    },
  });

  const account = data?.account;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">YouTube Integration</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Connect your YouTube channel to publish generated shorts seamlessly via the YouTube Data API v3.
        </p>
      </div>

      {account ? (
        <div className="space-y-4">
          {account.needsReauth && (
            <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-800/80 bg-amber-950/40 text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-white">Authorization Expired</div>
                <p className="text-xs text-amber-300">
                  YouTube reported invalid grant or revoked credentials. Please re-authenticate your channel to resume automatic uploads.
                </p>
                <Button
                  size="sm"
                  onClick={() => connectMutation.mutate()}
                  isLoading={connectMutation.isPending}
                  className="mt-2 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold h-8 text-xs"
                >
                  Re-authorize Channel
                </Button>
              </div>
            </div>
          )}

          <Card className="border-zinc-800 bg-zinc-900/80 shadow-xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600/20 text-red-500 border border-red-500/30">
                  <YoutubeIcon className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">{account.channelTitle || "Connected YouTube Channel"}</CardTitle>
                    <Badge variant={account.needsReauth ? "warning" : "success"}>
                      {account.needsReauth ? "Needs Re-auth" : "Active"}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs font-mono mt-0.5">
                    Channel ID: {account.channelId}
                  </CardDescription>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setDisconnectModalOpen(true)}
                className="text-red-400 border-red-900/60 hover:bg-red-950/40 gap-1.5"
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>Disconnect</span>
              </Button>
            </CardHeader>

            <CardContent className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                  <span className="text-zinc-400">Account Connected On</span>
                  <div className="font-medium text-white">{formatDate(account.createdAt)}</div>
                </div>
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                  <span className="text-zinc-400">Upload Permission Scope</span>
                  <div className="font-medium text-white">youtube.upload (Shorts Publishing)</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-950/50 border border-zinc-800/80 flex items-center justify-between text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>Tokens securely encrypted at rest via AES-256-GCM symmetric encryption.</span>
                </div>
                <a
                  href={`https://youtube.com/channel/${account.channelId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-red-400 hover:underline flex items-center gap-1 shrink-0"
                >
                  <span>View Channel</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="border-zinc-800 bg-zinc-900/60 py-8 text-center shadow-lg">
          <CardContent className="space-y-4 max-w-md mx-auto">
            <div className="h-16 w-16 mx-auto rounded-2xl bg-red-600/10 border border-red-500/20 flex items-center justify-center text-red-500">
              <YoutubeIcon className="h-8 w-8" />
            </div>

            <div className="space-y-1.5">
              <CardTitle className="text-xl">Connect YouTube Channel</CardTitle>
              <CardDescription className="text-xs">
                Authorize ShortsGen Studio to upload rendered 9:16 vertical videos directly to your channel as private drafts.
              </CardDescription>
            </div>

            <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 text-left text-xs text-zinc-400 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-zinc-300">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <span>Permissions & Privacy</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                We only request the minimal <code className="text-red-300">youtube.upload</code> scope. We will never edit existing public videos or modify channel configuration without your explicit command.
              </p>
            </div>

            <Button
              className="w-full bg-red-600 hover:bg-red-700 text-white gap-2 shadow-lg shadow-red-600/20 h-10"
              onClick={() => connectMutation.mutate()}
              isLoading={connectMutation.isPending || isLoading}
            >
              <span>Connect Channel with Google OAuth</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Disconnect Modal */}
      <Dialog open={disconnectModalOpen} onOpenChange={setDisconnectModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Disconnect YouTube Channel</DialogTitle>
            <DialogDescription>
              Are you sure you want to disconnect this YouTube channel? Scheduled or in-flight uploads will be aborted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDisconnectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => disconnectMutation.mutate()}
              isLoading={disconnectMutation.isPending}
            >
              Disconnect Channel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
