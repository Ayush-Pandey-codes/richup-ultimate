import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getMatchHistory, getUserStats } from "@/lib/stats";
import ProfileView from "@/components/profile/profile-view";
import AccountSettings from "./account-settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile — Richup Ultimate" };

export default async function MyProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");
  const [stats, history] = await Promise.all([getUserStats(user.id), getMatchHistory(user.id)]);
  return (
    <ProfileView
      username={user.username}
      avatar={user.avatar}
      isGuest={user.isGuest}
      createdAt={user.createdAt}
      email={user.email}
      emailVerified={user.emailVerified}
      stats={stats}
      history={history}
      isOwn
      actions={<AccountSettings user={user} />}
    />
  );
}
