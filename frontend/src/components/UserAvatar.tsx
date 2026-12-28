import Image from "next/image";
import type { AvatarCardSummary } from "@/lib/api-types";

type AvatarSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<
  AvatarSize,
  { container: string; text: string; sizes: string }
> = {
  xs: { container: "h-5 w-5", text: "text-[9px]", sizes: "20px" },
  sm: { container: "h-8 w-8", text: "text-xs", sizes: "32px" },
  md: { container: "h-14 w-14", text: "text-lg", sizes: "56px" },
  lg: { container: "h-16 w-16", text: "text-xl", sizes: "64px" },
};

interface UserAvatarProps {
  username: string;
  avatarCard?: Pick<
    AvatarCardSummary,
    "cardName" | "flavorName" | "artCropUri"
  > | null;
  size?: AvatarSize;
  rounded?: "full" | "xl";
  decorative?: boolean;
}

export function UserAvatar({
  username,
  avatarCard,
  size = "sm",
  rounded = "full",
  decorative = false,
}: UserAvatarProps) {
  const { container, text, sizes } = SIZE_CLASSES[size];
  const radiusClass = rounded === "full" ? "rounded-full" : "rounded-xl";
  const artUri = avatarCard?.artCropUri?.trim() || null;
  const cardLabel = avatarCard?.flavorName || avatarCard?.cardName || "card";

  if (artUri) {
    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden border border-cyber-cyan/60 bg-void ${container} ${radiusClass}`}
        aria-hidden={decorative || undefined}
      >
        <Image
          src={artUri}
          alt={decorative ? "" : `${username} avatar (${cardLabel})`}
          fill
          sizes={sizes}
          className="object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-cyber-cyan/50 bg-void font-mono font-bold text-cyber-cyan uppercase ${container} ${text} ${radiusClass}`}
      aria-hidden={decorative || undefined}
    >
      {username.slice(0, 2)}
    </span>
  );
}
