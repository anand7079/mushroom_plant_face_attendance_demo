import { useEffect, useState } from "react";
import { getKioskPhoto } from "../../services/kioskService";

interface AuthenticatedImageProps {
  src: string;
  alt: string;
  className?: string;
  adminPanelToken?: string;
}

export default function AuthenticatedImage({ src, alt, className, adminPanelToken }: AuthenticatedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    let url: string | null = null;
    let retryTimer: number | undefined;
    setObjectUrl(null);
    getKioskPhoto(src, adminPanelToken).then((created) => {
      url = created;
      if (active) setObjectUrl(created);
      else URL.revokeObjectURL(created);
    }).catch(() => {
      if (active) {
        const retryDelay = Math.min(30_000, 5_000 * 2 ** Math.min(retry, 3));
        retryTimer = window.setTimeout(() => setRetry((attempt) => attempt + 1), retryDelay);
      }
    });
    return () => {
      active = false;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, adminPanelToken, retry]);
  return objectUrl ? <img src={objectUrl} alt={alt} className={className} /> : <div className={`${className ?? ""} photo-placeholder`} aria-label="Photo unavailable">Photo loading</div>;
}
