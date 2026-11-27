import { useState } from 'react';
import { ExternalLink, Music2, Play, RotateCcw } from 'lucide-react';
import vinylCoverImg from '../assets/images/playlist_vinyl_cover_1795708262892.jpg';

interface YouTubePlayerProps {
  videoId: string;
  songTitle: string;
  artist: string;
  hookStartSeconds: number;
  autoplay?: boolean;
}

export function YouTubePlayer({
  videoId,
  songTitle,
  artist,
  hookStartSeconds,
  autoplay = true,
}: YouTubePlayerProps) {
  const [startAt, setStartAt] = useState(hookStartSeconds);
  const [embedKey, setEmbedKey] = useState(0);
  const [embedFailed, setEmbedFailed] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);

  const safeVideoId = /^[a-zA-Z0-9_-]{6,20}$/.test(videoId) ? videoId : '';
  const youtubeWatchUrl = safeVideoId
    ? `https://www.youtube.com/watch?v=${safeVideoId}&t=${Math.max(0, Math.floor(startAt))}s`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${songTitle} ${artist}`)}`;

  const embedUrl = safeVideoId
    ? `https://www.youtube-nocookie.com/embed/${safeVideoId}?start=${Math.max(
        0,
        Math.floor(startAt)
      )}&autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1&playsinline=1`
    : '';

  const replayHook = () => {
    setStartAt(hookStartSeconds);
    setEmbedFailed(false);
    setEmbedKey((k) => k + 1);
  };

  const playFromStart = () => {
    setStartAt(0);
    setEmbedFailed(false);
    setEmbedKey((k) => k + 1);
  };

  return (
    <div className="bg-[#181D2B] border border-white/10 rounded-2xl overflow-hidden">
      <div className="relative aspect-video w-full bg-[#0B0E16]">
        {safeVideoId && !embedFailed ? (
          <iframe
            key={`${safeVideoId}-${startAt}-${embedKey}`}
            src={embedUrl}
            title={`${songTitle} — ${artist}`}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            onError={() => setEmbedFailed(true)}
          />
        ) : (
          <div className="w-full h-full relative flex flex-col items-center justify-center p-6 text-center">
            {!coverImgFailed ? (
              <img
                src={vinylCoverImg}
                alt={`${songTitle} album vinyl artwork`}
                referrerPolicy="no-referrer"
                onError={() => setCoverImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-[#10131C]/90 via-[#10131C]/70 to-[#10131C]/40" />
            <div className="relative z-10 max-w-sm space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center mx-auto text-amber-300">
                <Music2 className="w-6 h-6" />
              </div>
              <p className="font-display text-lg font-bold text-white">{songTitle}</p>
              <p className="text-xs text-slate-300">
                Embedded playback is restricted for this video. Play it directly on YouTube.
              </p>
              <a
                href={youtubeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="material-ripple inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play on YouTube</span>
              </a>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#141825]">
        <div className="text-xs text-slate-400 flex items-center gap-2 tabular-nums">
          <span>Hook starts at {Math.floor(hookStartSeconds / 60)}:{String(hookStartSeconds % 60).padStart(2, '0')}</span>
          <span aria-hidden="true">·</span>
          <span>Official Clip</span>
        </div>

        <div className="flex items-center gap-2">
          {safeVideoId && (
            <>
              <button
                type="button"
                onClick={replayHook}
                className="material-ripple min-h-[38px] px-3 py-1.5 rounded-lg bg-[#21283B] text-slate-200 hover:bg-[#2A334B] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Hook</span>
              </button>
              <button
                type="button"
                onClick={playFromStart}
                className="material-ripple min-h-[38px] px-3 py-1.5 rounded-lg bg-[#21283B] text-slate-200 hover:bg-[#2A334B] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>From 0:00</span>
              </button>
            </>
          )}
          <a
            href={youtubeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="material-ripple min-h-[38px] px-3 py-1.5 rounded-lg border border-white/10 text-amber-300 hover:bg-amber-400/10 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open YouTube</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
