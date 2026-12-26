import { useEffect, useState } from 'react';
import { isSafeHttpUrl } from '../../lib/files';
import { getInitials } from './PastoralCharts';

interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  email?: string | null;
  className?: string;
}

export function UserAvatar({
  avatarUrl,
  name,
  email,
  className = 'avatar-soft',
}: UserAvatarProps) {
  const rawUrl = avatarUrl?.trim() || null;
  const cleanUrl = rawUrl && isSafeHttpUrl(rawUrl) ? rawUrl : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [cleanUrl]);

  const showImage = Boolean(cleanUrl && !imgFailed);

  return (
    <div className={className} aria-hidden="true">
      {showImage ? (
        <img
          src={cleanUrl!}
          alt=""
          className="user-avatar-img"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        getInitials(name, email)
      )}
    </div>
  );
}
