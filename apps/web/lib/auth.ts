import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import GithubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { NextResponse } from "next/server";
import { CloudUser, DEFAULT_USER_QUOTA_BYTES } from "@ofikur-cloud/shared";

import { getSupabaseAdmin } from "./supabaseAdmin";

export function normalizeEmail(email?: string | null): string {
  return email?.trim().toLowerCase() ?? "";
}

export function isAuthorAdminEmail(email?: string | null): boolean {
  const authorEmail = normalizeEmail(process.env.NEXT_PUBLIC_AUTHOR_EMAIL);
  return Boolean(authorEmail && normalizeEmail(email) === authorEmail);
}

const providers: NextAuthOptions["providers"] = [];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  );
}

if (process.env.GITHUB_ID && process.env.GITHUB_SECRET) {
  providers.push(
    GithubProvider({
      clientId: process.env.GITHUB_ID,
      clientSecret: process.env.GITHUB_SECRET,
    }),
  );
}

export const authOptions: NextAuthOptions = {
  providers,
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
};

/**
 * Resolves an authenticated session's email to an active `cloud_users` row.
 * Automatically provisions the configured author email as `admin`, or an email
 * pre-approved in `cloud_invites.allowed_email`.
 */
export async function resolveCloudUserByEmail(params: {
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
}): Promise<CloudUser | null> {
  const normalized = normalizeEmail(params.email);
  if (!normalized) return null;

  const supabase = getSupabaseAdmin();
  const { data: existing, error } = await supabase
    .from("cloud_users")
    .select("*")
    .eq("email", normalized)
    .maybeSingle<CloudUser>();

  if (error) {
    throw new Error(`Failed to fetch cloud user: ${error.message}`);
  }

  if (existing) {
    const nextName = params.name?.trim() || existing.name;
    const nextAvatar = params.avatarUrl?.trim() || existing.avatar_url;
    if (nextName !== existing.name || nextAvatar !== existing.avatar_url) {
      await supabase
        .from("cloud_users")
        .update({
          name: nextName ?? null,
          avatar_url: nextAvatar ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      return {
        ...existing,
        name: nextName ?? null,
        avatar_url: nextAvatar ?? null,
      };
    }
    return existing;
  }

  if (isAuthorAdminEmail(normalized)) {
    const { data: created, error: createError } = await supabase
      .from("cloud_users")
      .insert({
        email: normalized,
        name: params.name ?? "Owner",
        avatar_url: params.avatarUrl ?? null,
        role: "admin",
        quota_bytes: DEFAULT_USER_QUOTA_BYTES * 5,
      })
      .select("*")
      .single<CloudUser>();

    if (createError) {
      throw new Error(`Failed to provision admin user: ${createError.message}`);
    }
    return created;
  }

  // Check if the email was explicitly allowlisted in an active invite
  const nowIso = new Date().toISOString();
  const { data: invite } = await supabase
    .from("cloud_invites")
    .select("*")
    .ilike("allowed_email", normalized)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      max_uses: number;
      used_count: number;
      expires_at: string | null;
    }>();

  if (
    invite &&
    invite.used_count < invite.max_uses &&
    (!invite.expires_at || invite.expires_at > nowIso)
  ) {
    const { data: created, error: createError } = await supabase
      .from("cloud_users")
      .insert({
        email: normalized,
        name: params.name ?? null,
        avatar_url: params.avatarUrl ?? null,
        role: "member",
        quota_bytes: DEFAULT_USER_QUOTA_BYTES,
      })
      .select("*")
      .single<CloudUser>();

    if (createError) {
      throw new Error(`Failed to provision invited user: ${createError.message}`);
    }

    await supabase
      .from("cloud_invites")
      .update({ used_count: invite.used_count + 1 })
      .eq("id", invite.id);

    return created;
  }

  return null;
}

export async function getSessionIdentity() {
  const session = await getServerSession(authOptions);
  const email = normalizeEmail(session?.user?.email);
  if (!email) return null;
  return {
    email,
    name: session?.user?.name ?? null,
    avatarUrl: session?.user?.image ?? null,
  };
}

export async function requireCloudUser(): Promise<
  | { ok: true; user: CloudUser }
  | { ok: false; response: NextResponse }
> {
  const identity = await getSessionIdentity();
  if (!identity) {
    return {
      ok: false,
      response: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = await resolveCloudUserByEmail(identity);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Invite required", code: "INVITE_REQUIRED" },
        { status: 403 },
      ),
    };
  }

  if (!user.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Account is suspended" },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user };
}

export async function requireAdminUser(): Promise<
  | { ok: true; user: CloudUser }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth;
  if (auth.user.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ message: "Admin access required" }, { status: 403 }),
    };
  }
  return auth;
}
