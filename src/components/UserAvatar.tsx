import { useEffect, useState } from "react";
import type { ApiUser } from "../lib/api";

type UserAvatarProps = {
  user: Pick<ApiUser, "prenom" | "nom" | "avatarUrl">;
  size?: "default" | "profile";
  previewUrl?: string | null;
};

export default function UserAvatar({ user, size = "default", previewUrl }: UserAvatarProps) {
  const imageUrl = previewUrl || user.avatarUrl;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedUrl(null);
  }, [imageUrl]);

  const initials = `${user.prenom.charAt(0)}${user.nom.charAt(0)}`.toUpperCase();

  return (
    <span className={`avatar user-avatar user-avatar--${size}`} role="img" aria-label={`Photo de profil de ${user.prenom} ${user.nom}`}>
      {imageUrl && failedUrl !== imageUrl
        ? <img src={imageUrl} alt="" onError={() => setFailedUrl(imageUrl)} />
        : initials}
    </span>
  );
}
