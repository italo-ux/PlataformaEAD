import { useEffect, useRef, useState } from "react";
import { getYoutubeVideoId, loadYoutubeApi, type YoutubePlayer } from "../utils/youtube";

export default function YoutubeDurationPreview({ videoUrl, onDuration, onError }: {
  videoUrl: string;
  onDuration?: (seconds: number) => void;
  onError?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onDuration);
  const [message, setMessage] = useState("");
  const errorCallback = useRef(onError);
  useEffect(() => { errorCallback.current = onError; }, [onError]);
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
      callback.current?.(Math.round(seconds));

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

              capture(target);
              if (!captured) poll = window.setInterval(() => capture(target), 500);
            },
            onStateChange: ({ target }) => capture(target),
            onError: () => {
              if (disposed) return;
              window.clearInterval(poll);
              setMessage("Este vídeo não pode ser reproduzido aqui. Troque o link.");
              errorCallback.current?.();
            },
          },
        });
      }).catch(() => {
        if (!disposed) setMessage("Não foi possível carregar o YouTube. Recarregue a página e tente novamente.");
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
  if (!videoId || !/^[\w-]{11}$/.test(videoId)) return videoUrl.trim() ? <p role="alert">Informe um link de vídeo válido do YouTube.</p> : null;
  return (
    <div className="sm:col-span-2">
      <div ref={container} aria-label="Prévia do vídeo para obter a duração" className="aspect-video overflow-hidden rounded-lg bg-slate-100 [&_iframe]:h-full [&_iframe]:w-full" />
      {message && <p role="alert" className="mt-2 text-sm text-red-700">{message}</p>}
    </div>
  );
}
