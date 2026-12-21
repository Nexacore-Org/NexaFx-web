import { redirect } from "next/navigation";

/** #1389: Settings > Profile is the only profile editor. */
export default function ProfilePage() {
  redirect("/settings/profile");
}
