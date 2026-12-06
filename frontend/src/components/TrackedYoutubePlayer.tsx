import { useEffect, useRef, useState } from "react";
import type {
  PlaybackSessionInfo,
  PlaybackState,
  PlaybackUpdate,
} from "../services/journeyService";
import { JourneyRequestError } from "../services/journeyService";

import { getYoutubeVideoId, loadYoutubeApi, type YoutubePlayer } from "../utils/youtube";

interface TrackedYoutubePlayerProps {
  videoUrl: string;
  title: string;
  resumeAt: number;
  completed: boolean;
  onStart: (position: number) => Promise<PlaybackSessionInfo>;
  onHeartbeat: (
    sessionId: string,
    input: { sequencia: number; posicao_segundos: number; estado: PlaybackState },
  ) => Promise<PlaybackUpdate>;
  onEnd: (
    sessionId: string,
    input: { sequencia: number; posicao_segundos: number },
  ) => Promise<PlaybackUpdate>;
  onUpdate: (update: PlaybackUpdate) => void;
  onError: (message: string) => void;
  onAvailable?: () => void;
}

export default function TrackedYoutubePlayer({
  videoUrl,
  title,
  resumeAt,
  completed,
  onStart,
  onHeartbeat,
  onEnd,
  onUpdate,
  onError,
  onAvailable,
}: TrackedYoutubePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YoutubePlayer | null>(null);
  const sessionRef = useRef<PlaybackSessionInfo | null>(null);
  const queueRef = useRef(Promise.resolve());
  const requestInFlightRef = useRef(false);
  const playingRef = useRef(false);
  const callbacksRef = useRef({ onStart, onHeartbeat, onEnd, onUpdate, onError, onAvailable });
  const resumeAtRef = useRef(resumeAt);
  const completedRef = useRef(completed);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onStart, onHeartbeat, onEnd, onUpdate, onError, onAvailable };
    completedRef.current = completed;
  }, [completed, onEnd, onError, onHeartbeat, onStart, onUpdate, onAvailable]);

  useEffect(() => {
    const videoId = getYoutubeVideoId(videoUrl);
    if (!videoId || !containerRef.current) {
      callbacksRef.current.onError("A URL desta aula não é um vídeo válido do YouTube.");
      return;
    }
    let disposed = false;
    let interval: number | undefined;

    const ensureSession = async (position: number) => {
      if (sessionRef.current) return sessionRef.current;
      const session = await callbacksRef.current.onStart(position);
      if (!disposed) sessionRef.current = session;
      return session;
    };

    const submit = (state: PlaybackState, close = false) => {
      const player = playerRef.current;
      if (!player || completedRef.current) return;

      let position = Math.floor(player.getCurrentTime());

      // Se o evento for de encerramento real (ENDED), enviamos a duração total exata do vídeo
      if (state === "ended" || close) {
        const duration = Math.floor(player.getDuration());
        if (duration > 0) {
          position = duration;
        }
      }

      queueRef.current = queueRef.current
        .then(async () => {
          requestInFlightRef.current = true;
          let session = await ensureSession(position);
          const sequence = session.sequencia + 1;
          try {
            const update = close
              ? await callbacksRef.current.onEnd(session.id, {
                  sequencia: sequence,
                  posicao_segundos: position,
                })
              : await callbacksRef.current.onHeartbeat(session.id, {
                  sequencia: sequence,
                  posicao_segundos: position,
                  estado: state,
                });
            session = { ...session, sequencia: update.sequencia };
            sessionRef.current = close || state === "ended" ? null : session;
            callbacksRef.current.onUpdate(update);
          } catch (reason) {
            if (reason instanceof JourneyRequestError && reason.status === 409) {
              sessionRef.current = null;
              if (!close && state === "playing" && !disposed) {
                await ensureSession(position);
              }
              return;
            }
            throw reason;
          } finally {
            requestInFlightRef.current = false;
          }
        })
        .catch((reason: unknown) =>
          callbacksRef.current.onError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível salvar o progresso.",
          ),
        );
    };

    void loadYoutubeApi()
      .then((YT) => {
        if (disposed || !containerRef.current) return;
        playerRef.current = new YT.Player(containerRef.current, {
          videoId,
          playerVars: { controls: 1, rel: 0, modestbranding: 1, enablejsapi: 1 },
          events: {
            onReady: ({ target }) => {
              if (resumeAtRef.current > 0 && !completedRef.current) {
                target.seekTo(resumeAtRef.current, true);
              }
              setReady(true);
              if (typeof target.getDuration === "function" && target.getDuration() > 0) callbacksRef.current.onAvailable?.();
            },
            onStateChange: ({ data, target }) => {
              if (typeof target.getDuration === "function" && target.getDuration() > 0) callbacksRef.current.onAvailable?.();
              playingRef.current = data === YT.PlayerState.PLAYING;
              if (data === YT.PlayerState.PLAYING) submit("playing");
              if (data === YT.PlayerState.PAUSED) submit("paused");
              // Apenas quando o YouTube dispara ENDED é que fechamos a aula como 100%
              if (data === YT.PlayerState.ENDED) submit("ended");
            },
            onError: () => {
              playingRef.current = false;
              callbacksRef.current.onError(
                "O vídeo está indisponível ou não permite incorporação.",
              );
            },
          },
        });

        // Intervalo apenas para salvar a posição (heartbeat) a cada 5s, sem avançar porcentagem prematuramente
        interval = window.setInterval(() => {
          if (playingRef.current) {
            submit("playing");
          }
        }, 5000);
      })
      .catch((reason: unknown) =>
        callbacksRef.current.onError(
          reason instanceof Error
            ? reason.message
            : "Não foi possível carregar o player do YouTube.",
        ),
      );

    const flush = () => {
      const player = playerRef.current;
      const session = sessionRef.current;
      if (!player || !session || requestInFlightRef.current || completedRef.current) return;
      requestInFlightRef.current = true;
      const position = Math.floor(player.getCurrentTime());
      void callbacksRef.current
        .onEnd(session.id, {
          sequencia: session.sequencia + 1,
          posicao_segundos: position,
        })
        .catch(() => undefined);
      sessionRef.current = null;
    };
    window.addEventListener("pagehide", flush);
    return () => {
      disposed = true;
      playingRef.current = false;
      if (interval) window.clearInterval(interval);
      window.removeEventListener("pagehide", flush);
      const player = playerRef.current;
      if (player && sessionRef.current && !completedRef.current) {
        const position = Math.floor(player.getCurrentTime());
        void queueRef.current.then(() => {
          const latestSession = sessionRef.current;
          if (!latestSession) return;
          sessionRef.current = null;
          return callbacksRef.current
            .onEnd(latestSession.id, {
              sequencia: latestSession.sequencia + 1,
              posicao_segundos: position,
            })
            .catch(() => undefined);
        });
      }
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoUrl]);

  return (
    <div className="relative aspect-video bg-slate-950" aria-label={title}>
      <div ref={containerRef} className="h-full w-full" />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950 text-sm font-semibold text-white">
          Carregando vídeo...
        </div>
      )}
    </div>
  );
}

export function YoutubeDurationPreview({ videoUrl, onDuration }: {
  videoUrl: string;
  onDuration: (seconds: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onDuration);
  const [message, setMessage] = useState("Carregando prévia do YouTube...");
  useEffect(() => { callback.current = onDuration; }, [onDuration]);
  useEffect(() => {
    const videoId = getYoutubeVideoId(videoUrl);
    if (!videoId || !/^[\w-]{11}$/.test(videoId)) return;
    let disposed = false;
    let player: YoutubePlayer | undefined;
    let poll: number | undefined;
    let captured = false;
    const capture = (target: YoutubePlayer) => {
      if (disposed || captured) return;
      const seconds = target.getDuration();
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      captured = true;
      window.clearInterval(poll);
      callback.current(Math.round(seconds));
      setMessage("Duração preenchida automaticamente pelo YouTube.");
    };
    const timer = window.setTimeout(() => {
      void loadYoutubeApi().then((YT) => {
        if (disposed || !container.current) return;
        const element = document.createElement("div");
        container.current.replaceChildren(element);
        player = new YT.Player(element, {
          videoId,
          playerVars: { controls: 1, rel: 0, playsinline: 1 },
          events: {
            onReady: ({ target }) => {
              if (disposed) return;
              setMessage("Se a duração não aparecer, inicie o vídeo nesta prévia.");
              capture(target);
              if (!captured) poll = window.setInterval(() => capture(target), 500);
            },
            onStateChange: ({ target }) => capture(target),
            onError: () => {
              if (disposed) return;
              window.clearInterval(poll);
              setMessage("Não foi possível ler este vídeo. Confira o link e a permissão de incorporação ou informe a duração manualmente.");
            },
          },
        });
      }).catch(() => {
        if (!disposed) setMessage("Não foi possível carregar o YouTube. Informe a duração manualmente ou tente novamente com o link.");
      });
    }, 600);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.clearInterval(poll);
      player?.destroy();
    };
  }, [videoUrl]);
  const videoId = getYoutubeVideoId(videoUrl);
  if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null;
  return (
    <div className="sm:col-span-2">
      <div ref={container} aria-label="Prévia do vídeo para obter a duração" className="aspect-video overflow-hidden rounded-lg bg-slate-100 [&_iframe]:h-full [&_iframe]:w-full" />
      <p role="status" className="mt-2 text-xs text-slate-600">{message}</p>
    </div>
  );
}
