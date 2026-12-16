import React, { useEffect, useRef, useState } from 'react';
import { buildInstagramPermalink } from '../../utils/instagramEmbedUrl';

/** Altura suficiente para el player de Reels dentro del iframe oficial. */
const EMBED_HEIGHT_PX = 780;

interface LazyInstagramEmbedProps {
  /** Permalink o URL de reel/post (también acepta /usuario/reel/…). */
  permalink: string;
  title: string;
  className?: string;
  /** Si true, monta el reproductor de inmediato (video destacado). */
  priority?: boolean;
}

/**
 * Iframe oficial de Instagram: el reel se reproduce dentro de la página al pulsar play.
 */
export const LazyInstagramEmbed: React.FC<LazyInstagramEmbedProps> = ({
  permalink,
  title,
  className,
  priority = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(priority);
  const canonicalPermalink = buildInstagramPermalink(permalink);
  const embedSrc = canonicalPermalink ? `${canonicalPermalink}embed/captioned/` : null;

  useEffect(() => {
    if (priority || shouldLoad) return;

    const globalWindow = globalThis.window;
    if (!globalWindow) return;

    const el = containerRef.current;
    if (!el) return;

    if (!('IntersectionObserver' in globalWindow)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect();
          setShouldLoad(true);
        }
      },
      { root: null, rootMargin: '480px 0px', threshold: 0 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [priority, shouldLoad]);

  if (!embedSrc) {
    return (
      <div className={`p-6 text-center text-sm text-dark-500 ${className ?? ''}`.trim()}>
        Enlace de Instagram no válido.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden bg-white ${className ?? ''}`.trim()}
      style={{ minHeight: EMBED_HEIGHT_PX }}
    >
      {shouldLoad ? (
        <iframe
          title={title}
          src={embedSrc}
          className="mx-auto block w-full max-w-[540px] border-0"
          width="100%"
          height={EMBED_HEIGHT_PX}
          allow="autoplay; encrypted-media; picture-in-picture; clipboard-write; fullscreen; web-share"
          allowFullScreen
          loading={priority ? 'eager' : 'lazy'}
          referrerPolicy="origin-when-cross-origin"
        />
      ) : (
        <div
          className="flex w-full items-center justify-center bg-gradient-to-b from-dark-100 to-white"
          style={{ minHeight: EMBED_HEIGHT_PX }}
          aria-hidden
        >
          <div className="h-10 w-10 rounded-full bg-dark-200" />
        </div>
      )}
    </div>
  );
};
