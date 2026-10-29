import { useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { PipelineSseEvent } from "@youtube-short/shared";
import { queryKeys } from "./query-keys.js";

interface UseJobEventsOptions {
  enabled?: boolean;
  onEvent?: (event: PipelineSseEvent) => void;
}

export function useJobEvents(sourceVideoId: string | undefined, options: UseJobEventsOptions = {}) {
  const { enabled = true, onEvent } = options;
  const [latestEvent, setLatestEvent] = useState<PipelineSseEvent | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const queryClient = useQueryClient();
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!enabled || !sourceVideoId) {
      return;
    }

    const sseUrl = `/api/source-videos/${sourceVideoId}/events`;
    const es = new EventSource(sseUrl, { withCredentials: true });
    eventSourceRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
      setError(null);
    };

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as PipelineSseEvent;
        setLatestEvent(parsed);
        if (onEvent) {
          onEvent(parsed);
        }

        // Invalidate relevant queries as progress updates
        queryClient.invalidateQueries({
          queryKey: queryKeys.sourceVideos.detail(sourceVideoId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.sourceVideos.job(sourceVideoId),
        });

        if (parsed.type === "done") {
          queryClient.invalidateQueries({
            queryKey: queryKeys.sourceVideos.candidates(sourceVideoId),
          });
          queryClient.invalidateQueries({
            queryKey: queryKeys.sourceVideos.shorts(sourceVideoId),
          });
          queryClient.invalidateQueries({
            queryKey: queryKeys.dashboard.stats(),
          });
        }
      } catch (err: unknown) {
        console.error("Failed to parse SSE message", err);
      }
    };

    es.onerror = () => {
      setIsConnected(false);
      setError(new Error("SSE connection lost. Reconnecting..."));
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
      setIsConnected(false);
    };
  }, [sourceVideoId, enabled, queryClient, onEvent]);

  return { latestEvent, isConnected, error };
}

