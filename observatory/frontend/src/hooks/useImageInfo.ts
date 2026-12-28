import { useEffect, useState } from 'react';

export interface ImageInfo {
  status: 'loading' | 'ok' | 'error';
  width: number;
  height: number;
}

const LOADING: ImageInfo = { status: 'loading', width: 0, height: 0 };

/** Checks that an image really loads (and how big it is) before the UI relies on it. */
export function useImageInfo(url: string): ImageInfo {
  const [info, setInfo] = useState<ImageInfo>(LOADING);
  useEffect(() => {
    let cancelled = false;
    setInfo(LOADING);
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setInfo({ status: 'ok', width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      if (!cancelled) setInfo({ status: 'error', width: 0, height: 0 });
    };
    img.src = url;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [url]);
  return info;
}