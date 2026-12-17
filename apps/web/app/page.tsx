import { redirect } from "next/navigation";

import { getSessionIdentity, resolveCloudUserByEmail } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const identity = await getSessionIdentity();
  if (!identity) {
    redirect("/login");
  }

  const user = await resolveCloudUserByEmail(identity);
  if (!user) {
    redirect("/invite");
  }

  redirect("/drive");
}
