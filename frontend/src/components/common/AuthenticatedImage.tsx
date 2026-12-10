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
  useEffect(() => {
    let active = true;
    let url: string | null = null;
    getKioskPhoto(src, adminPanelToken).then((created) => {
      url = created;
      if (active) setObjectUrl(created);
      else URL.revokeObjectURL(created);
    }).catch(() => setObjectUrl(null));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, adminPanelToken]);
  return objectUrl ? <img src={objectUrl} alt={alt} className={className} /> : <div className={`${className ?? ""} photo-placeholder`} aria-label="Photo unavailable">Photo loading</div>;
}
