import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMatchHistory, getUserByUsername, getUserStats } from "@/lib/stats";
import ProfileView from "@/components/profile/profile-view";

export const dynamic = "force-dynamic";

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [viewer, profile] = await Promise.all([getCurrentUser(), getUserByUsername(username)]);
  if (!profile) notFound();
  if (viewer?.id === profile.id) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-muted">That is you.</p>
        <Link href="/profile" className="btn btn-primary mt-3">Open my profile</Link>
      </div>
    );
  }
  const [stats, history] = await Promise.all([getUserStats(profile.id), getMatchHistory(profile.id)]);
  return (
    <ProfileView
      username={profile.username}
      avatar={profile.avatar}
      isGuest={profile.isGuest}
      createdAt={profile.createdAt.toISOString()}
      email={null}
      emailVerified={profile.emailVerified}
      stats={stats}
      history={history}
      isOwn={false}
    />
  );
}
