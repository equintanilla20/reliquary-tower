import { UserProfileView } from "@/components/profile/UserProfileView";

interface UserProfilePageProps {
  params: Promise<{ username: string }>;
}

export default async function UserProfilePage({
  params,
}: UserProfilePageProps) {
  const { username } = await params;
  return <UserProfileView username={decodeURIComponent(username)} />;
}
