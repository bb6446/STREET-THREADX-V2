import React, { useState, useEffect, useRef } from 'react';
import { ImageOff } from 'lucide-react';

interface LazyImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  wrapperClassName?: string;
  placeholderClassName?: string;
  rootMargin?: string;
  threshold?: number | number[];
  eager?: boolean;
  keepPreviousOnSrcChange?: boolean;
}

export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
  wrapperClassName = 'w-full h-full',
  placeholderClassName = 'bg-[#031026]',
  rootMargin = '200px 0px',
  threshold = 0.01,
  eager = false,
  keepPreviousOnSrcChange = false,
  onLoad,
  onError,
  referrerPolicy = 'no-referrer',
  ...imgProps
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [inView, setInView] = useState<boolean>(() => {
    if (eager) return true;
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return true;
    }
    return false;
  });

  const [activeSrc, setActiveSrc] = useState<string | undefined>(src || fallbackSrc);
  const [triedFallback, setTriedFallback] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    const nextSrc = src || fallbackSrc;
    setActiveSrc(nextSrc);
    setTriedFallback(!src && !!fallbackSrc);
    setHasError(!nextSrc);
    if (!keepPreviousOnSrcChange) {
      setIsLoaded(false);
    }
  }, [src, fallbackSrc, keepPreviousOnSrcChange]);

  useEffect(() => {
    if (eager || inView) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin, threshold }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, inView, rootMargin, threshold]);

  useEffect(() => {
    if (!inView || !activeSrc) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [inView, activeSrc]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setIsLoaded(true);
    setHasError(false);
    if (onLoad) onLoad(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!triedFallback && fallbackSrc && activeSrc !== fallbackSrc) {
      setTriedFallback(true);
      setActiveSrc(fallbackSrc);
      setIsLoaded(false);
      return;
    }
    const ultimateFallback = 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&q=80&w=800&fm=webp';
    if (activeSrc !== ultimateFallback) {
      setActiveSrc(ultimateFallback);
      setIsLoaded(false);
      return;
    }
    setHasError(true);
    setIsLoaded(false);
    if (onError) onError(e);
  };

  return (
    <div
      ref={containerRef}
      data-lazy-container="true"
      data-in-view={inView ? 'true' : 'false'}
      data-lazy-loaded={isLoaded ? 'true' : 'false'}
      className={`relative overflow-hidden ${wrapperClassName}`}
    >
      {/* Skeleton loading placeholder shown until image decodes */}
      {!isLoaded && !hasError && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${placeholderClassName} animate-pulse pointer-events-none`}
        />
      )}

      {/* CSS Fallback container on load error or empty URL */}
      {hasError ? (
        <div
          role="img"
          aria-label={alt}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#061124] via-[#030b1a] to-[#01050e] text-zinc-500 p-3 text-center"
        >
          <ImageOff className="w-5 h-5 text-zinc-600" />
          {alt && (
            <span className="text-[10px] font-medium text-zinc-400 line-clamp-2 max-w-[90%]">
              {alt}
            </span>
          )}
        </div>
      ) : (
        inView && activeSrc && (
          <div
            className={`w-full h-full transition-opacity duration-300 ${
              isLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <img
              ref={imgRef}
              src={activeSrc}
              alt={alt}
              decoding="async"
              referrerPolicy={referrerPolicy}
              onLoad={handleLoad}
              onError={handleError}
              className={className}
              {...imgProps}
            />
          </div>
        )
      )}
    </div>
  );
};
