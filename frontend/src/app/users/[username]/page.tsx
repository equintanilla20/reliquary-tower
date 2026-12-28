import type { Metadata } from "next";
import { UserProfileView } from "@/components/profile/UserProfileView";
import { getUserProfileMetadata } from "@/lib/seo";

interface UserProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: UserProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return getUserProfileMetadata(decodeURIComponent(username));
}

export default async function UserProfilePage({
  params,
}: UserProfilePageProps) {
  const { username } = await params;
  return <UserProfileView username={decodeURIComponent(username)} />;
}
