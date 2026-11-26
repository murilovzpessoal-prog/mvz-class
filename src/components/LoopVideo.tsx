import React, { useEffect, useRef, useState } from 'react';
import { quickNormalizeVideoUrl, resolveVideoUrl } from '../lib/videoResolver';

interface LoopVideoProps {
  src: string;
  poster?: string;
  className?: string;
  isContain?: boolean;
  onStatusChange?: (status: 'loading' | 'ready' | 'error', resolvedUrl?: string, errorMsg?: string) => void;
}

export function LoopVideo({
  src,
  poster,
  className = '',
  isContain = false,
  onStatusChange
}: LoopVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => quickNormalizeVideoUrl(src));
  const [hasError, setHasError] = useState(false);

  // Auto-correção caso o link salvo seja uma página/álbum do Imgur, .gifv, Dropbox ou Google Drive
  useEffect(() => {
    let active = true;
    setHasError(false);

    const initial = quickNormalizeVideoUrl(src);
    setResolvedSrc(initial);

    const needsDeepResolve =
      /imgur\.com\/(?:a|gallery|t\/)/i.test(src) ||
      (/imgur\.com\//i.test(src) && !/\.mp4(\?.*)?$/i.test(initial));

    if (needsDeepResolve) {
      onStatusChange?.('loading');
      resolveVideoUrl(src).then((res) => {
        if (!active) return;
        if (res.error || !res.url) {
          setHasError(true);
          onStatusChange?.('error', '', res.error || 'Vídeo inválido.');
        } else {
          setResolvedSrc(res.url);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [src]);

  // Garante atributos no DOM (defaultMuted, muted, playsinline, webkit-playsinline, referrerpolicy) e play() contínuo
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !resolvedSrc) return;

    video.defaultMuted = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('referrerpolicy', 'no-referrer');

    const tryPlay = () => {
      if (!video) return;
      video.defaultMuted = true;
      video.muted = true;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Retry muted playback on next frame if browser blocked initial attempt
          video.muted = true;
          setTimeout(() => {
            video.play().catch(() => {});
          }, 150);
        });
      }
    };

    tryPlay();
  }, [resolvedSrc]);

  if (!resolvedSrc || hasError) {
    return (
      <div className={`flex items-center justify-center bg-[#050508] text-white/40 text-xs p-4 text-center ${className}`}>
        Vídeo indisponível
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      key={resolvedSrc}
      src={resolvedSrc}
      poster={poster}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      // @ts-expect-error referrerPolicy on video element is supported by browsers to bypass Imgur referer check
      referrerPolicy="no-referrer"
      onLoadedData={() => {
        setHasError(false);
        onStatusChange?.('ready', resolvedSrc);
        if (videoRef.current) {
          videoRef.current.defaultMuted = true;
          videoRef.current.muted = true;
          videoRef.current.play().catch(() => {});
        }
      }}
      onCanPlay={() => {
        if (videoRef.current && videoRef.current.paused) {
          videoRef.current.muted = true;
          videoRef.current.play().catch(() => {});
        }
      }}
      onError={() => {
        // Se falhou e era um link do Imgur ainda não resolvido profundamente, tenta resolver
        if (/imgur\.com/i.test(src) && resolvedSrc === quickNormalizeVideoUrl(src)) {
          resolveVideoUrl(src).then((res) => {
            if (res.url && res.url !== resolvedSrc) {
              setResolvedSrc(res.url);
            } else {
              setHasError(true);
              onStatusChange?.('error', '', res.error || 'Não foi possível carregar este vídeo.');
            }
          });
        } else {
          setHasError(true);
          onStatusChange?.('error', '', 'Não foi possível reproduzir o vídeo desta URL.');
        }
      }}
      className={`${className} ${isContain ? 'object-contain bg-black' : 'object-cover'}`}
    />
  );
}
