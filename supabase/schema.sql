-- Run this script in Supabase SQL Editor.
-- All tables use the `cloud_` prefix so this schema can run safely in a standalone
-- Supabase project OR share an existing Supabase database without table collisions.

-- 1. Users (invite-only members + owner admin)
create table if not exists public.cloud_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  avatar_url text,
  role text not null default 'member' check (role in ('admin', 'member')),
  quota_bytes bigint not null default 21474836480, -- 20 GiB default
  used_bytes bigint not null default 0 check (used_bytes >= 0),
  is_active boolean not null default true,
  ban_reason text,
  banned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Invites (admin-issued invite links or email allowlist)
create table if not exists public.cloud_invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  allowed_email text,
  note text,
  max_uses int not null default 1 check (max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  created_by uuid references public.cloud_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_invites_allowed_email
  on public.cloud_invites (lower(allowed_email))
  where allowed_email is not null;

-- 3. Folders (hierarchical directory tree per user)
create table if not exists public.cloud_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cloud_users(id) on delete cascade,
  parent_id uuid references public.cloud_folders(id) on delete cascade,
  name text not null,
  is_trashed boolean not null default false,
  trashed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_cloud_folders_unique_active_name
  on public.cloud_folders (
    user_id,
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(name)
  )
  where is_trashed = false;

create index if not exists idx_cloud_folders_user_parent
  on public.cloud_folders (user_id, parent_id, is_trashed);

-- 4. Physical Storage Objects (encrypted DEK + ref_count for zero-copy transfers)
create table if not exists public.cloud_storage_objects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.cloud_users(id) on delete cascade,
  sha256_hash text not null,
  original_size bigint not null check (original_size >= 0),
  chunk_size int not null check (chunk_size > 0),
  total_chunks int not null check (total_chunks > 0),
  encrypted_dek text not null,
  thumbnail_path text,
  ref_count int not null default 1 check (ref_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_storage_objects_dedup
  on public.cloud_storage_objects (owner_id, sha256_hash, original_size);

-- 5. Physical Telegram Chunks belonging to a Storage Object
create table if not exists public.cloud_storage_chunks (
  id uuid primary key default gen_random_uuid(),
  storage_object_id uuid not null references public.cloud_storage_objects(id) on delete cascade,
  chunk_index int not null check (chunk_index >= 0),
  channel_index int not null default 0,
  bot_index int not null default 0,
  telegram_message_id bigint not null,
  telegram_file_id text not null,
  telegram_file_unique_id text not null,
  iv_base64 text not null,
  plain_size int not null check (plain_size >= 0),
  encrypted_size int not null check (encrypted_size >= 0),
  created_at timestamptz not null default now(),
  unique (storage_object_id, chunk_index)
);

-- 6. Logical User Files
create table if not exists public.cloud_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cloud_users(id) on delete cascade,
  folder_id uuid references public.cloud_folders(id) on delete set null,
  current_version_id uuid,
  name text not null,
  mime_type text not null,
  media_kind text not null check (media_kind in ('photo', 'video', 'audio', 'document', 'other')),
  size_bytes bigint not null check (size_bytes >= 0),
  thumbnail_path text,
  taken_at timestamptz,
  exif_meta jsonb,
  is_starred boolean not null default false,
  is_sensitive boolean not null default false,
  is_trashed boolean not null default false,
  trashed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_files_user_folder
  on public.cloud_files (user_id, folder_id, is_trashed, created_at desc);

create index if not exists idx_cloud_files_gallery
  on public.cloud_files (user_id, media_kind, is_trashed, coalesce(taken_at, created_at) desc);

-- 7. File Versions
create table if not exists public.cloud_file_versions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.cloud_files(id) on delete cascade,
  storage_object_id uuid not null references public.cloud_storage_objects(id) on delete restrict,
  version_number int not null default 1 check (version_number > 0),
  size_bytes bigint not null check (size_bytes >= 0),
  exif_meta jsonb,
  taken_at timestamptz,
  created_at timestamptz not null default now(),
  unique (file_id, version_number)
);

alter table public.cloud_files
  drop constraint if exists fk_cloud_files_current_version;

alter table public.cloud_files
  add constraint fk_cloud_files_current_version
  foreign key (current_version_id)
  references public.cloud_file_versions(id)
  on delete set null;

-- 8. Upload Sessions (for resumable chunked uploads)
create table if not exists public.cloud_upload_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.cloud_users(id) on delete cascade,
  folder_id uuid references public.cloud_folders(id) on delete set null,
  target_file_id uuid references public.cloud_files(id) on delete set null,
  filename text not null,
  mime_type text not null,
  media_kind text not null check (media_kind in ('photo', 'video', 'audio', 'document', 'other')),
  total_size bigint not null check (total_size >= 0),
  sha256_hash text not null,
  chunk_size int not null check (chunk_size > 0),
  total_chunks int not null check (total_chunks > 0),
  encrypted_dek text not null,
  thumbnail_path text,
  taken_at timestamptz,
  exif_meta jsonb,
  client_risk_score double precision not null default 0,
  is_sensitive_flagged boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'completed', 'aborted', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cloud_upload_chunks (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references public.cloud_upload_sessions(id) on delete cascade,
  chunk_index int not null check (chunk_index >= 0),
  channel_index int not null default 0,
  bot_index int not null default 0,
  telegram_message_id bigint not null,
  telegram_file_id text not null,
  telegram_file_unique_id text not null,
  iv_base64 text not null,
  plain_size int not null check (plain_size >= 0),
  encrypted_size int not null check (encrypted_size >= 0),
  created_at timestamptz not null default now(),
  unique (upload_id, chunk_index)
);

-- 9. Direct User-to-User Transfers (Inbox)
create table if not exists public.cloud_user_transfers (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.cloud_users(id) on delete cascade,
  recipient_id uuid not null references public.cloud_users(id) on delete cascade,
  source_file_id uuid references public.cloud_files(id) on delete set null,
  storage_object_id uuid not null references public.cloud_storage_objects(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  media_kind text not null check (media_kind in ('photo', 'video', 'audio', 'document', 'other')),
  size_bytes bigint not null check (size_bytes >= 0),
  thumbnail_path text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'saved', 'expired', 'revoked')),
  saved_file_id uuid references public.cloud_files(id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_user_transfers_recipient
  on public.cloud_user_transfers (recipient_id, status, created_at desc);

create index if not exists idx_cloud_user_transfers_sender
  on public.cloud_user_transfers (sender_id, created_at desc);

-- 10. Public / Protected Share Links
create table if not exists public.cloud_share_links (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.cloud_files(id) on delete cascade,
  created_by uuid not null references public.cloud_users(id) on delete cascade,
  slug text not null unique,
  password_hash text,
  max_downloads int check (max_downloads is null or max_downloads > 0),
  download_count int not null default 0 check (download_count >= 0),
  allow_preview boolean not null default true,
  strip_exif boolean not null default true,
  expires_at timestamptz,
  is_revoked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_share_links_file_id on public.cloud_share_links (file_id);
create index if not exists idx_cloud_share_links_created_by on public.cloud_share_links (created_by);
create index if not exists idx_cloud_files_folder_id on public.cloud_files (folder_id);
create index if not exists idx_cloud_files_current_version_id on public.cloud_files (current_version_id);
create index if not exists idx_cloud_folders_parent_id on public.cloud_folders (parent_id);
create index if not exists idx_cloud_upload_sessions_folder_id on public.cloud_upload_sessions (folder_id);
create index if not exists idx_cloud_upload_sessions_target_file_id on public.cloud_upload_sessions (target_file_id);
create index if not exists idx_cloud_user_transfers_saved_file_id on public.cloud_user_transfers (saved_file_id);
create index if not exists idx_cloud_user_transfers_source_file_id on public.cloud_user_transfers (source_file_id);
create index if not exists idx_cloud_user_transfers_storage_object_id on public.cloud_user_transfers (storage_object_id);

-- 11. Atomic helper RPCs (called via service role only)
create or replace function public.cloud_adjust_used_bytes(
  target_user_id uuid,
  delta bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_used bigint;
begin
  update public.cloud_users
  set used_bytes = greatest(0, used_bytes + delta),
      updated_at = now()
  where id = target_user_id
  returning used_bytes into new_used;

  return coalesce(new_used, 0);
end;
$$;

create or replace function public.cloud_adjust_storage_ref(
  target_object_id uuid,
  delta int
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_ref int;
begin
  update public.cloud_storage_objects
  set ref_count = greatest(0, ref_count + delta)
  where id = target_object_id
  returning ref_count into new_ref;

  return coalesce(new_ref, 0);
end;
$$;

create or replace function public.cloud_try_consume_share_download(
  target_share_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_id uuid;
begin
  update public.cloud_share_links
  set download_count = download_count + 1
  where id = target_share_id
    and is_revoked = false
    and (expires_at is null or expires_at > now())
    and (max_downloads is null or download_count < max_downloads)
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

revoke execute on function public.cloud_adjust_used_bytes(uuid, bigint) from public, anon, authenticated;
grant execute on function public.cloud_adjust_used_bytes(uuid, bigint) to service_role;

revoke execute on function public.cloud_adjust_storage_ref(uuid, int) from public, anon, authenticated;
grant execute on function public.cloud_adjust_storage_ref(uuid, int) to service_role;

revoke execute on function public.cloud_try_consume_share_download(uuid) from public, anon, authenticated;
grant execute on function public.cloud_try_consume_share_download(uuid) to service_role;

-- Additional foreign-key & query indexes
create index if not exists idx_cloud_invites_created_by on public.cloud_invites (created_by);
create index if not exists idx_cloud_file_versions_storage_obj on public.cloud_file_versions (storage_object_id);
create index if not exists idx_cloud_upload_sessions_user_status on public.cloud_upload_sessions (user_id, status, expires_at);

-- 12. Channels (Public/Shared File Chat Channels - invite members per channel)
create table if not exists public.cloud_channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  owner_id uuid not null references public.cloud_users(id) on delete cascade,
  invite_code text not null unique,
  allow_member_post boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_channels_owner_id
  on public.cloud_channels (owner_id);

create table if not exists public.cloud_channel_members (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.cloud_channels(id) on delete cascade,
  user_id uuid not null references public.cloud_users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  invited_by uuid references public.cloud_users(id) on delete set null,
  joined_at timestamptz not null default now(),
  unique (channel_id, user_id)
);

create index if not exists idx_cloud_channel_members_user_id
  on public.cloud_channel_members (user_id, joined_at desc);

create index if not exists idx_cloud_channel_members_invited_by
  on public.cloud_channel_members (invited_by);

create table if not exists public.cloud_channel_invites (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.cloud_channels(id) on delete cascade,
  code text not null unique,
  invited_email text,
  invited_by uuid references public.cloud_users(id) on delete set null,
  max_uses int not null default 25 check (max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_channel_invites_channel_id
  on public.cloud_channel_invites (channel_id, created_at desc);

create index if not exists idx_cloud_channel_invites_email
  on public.cloud_channel_invites (lower(invited_email))
  where invited_email is not null;

create index if not exists idx_cloud_channel_invites_invited_by
  on public.cloud_channel_invites (invited_by);

create table if not exists public.cloud_channel_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.cloud_channels(id) on delete cascade,
  sender_id uuid not null references public.cloud_users(id) on delete cascade,
  message text,
  source_file_id uuid references public.cloud_files(id) on delete set null,
  storage_object_id uuid references public.cloud_storage_objects(id) on delete set null,
  file_name text,
  mime_type text,
  media_kind text check (media_kind is null or media_kind in ('photo', 'video', 'audio', 'document', 'other')),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  thumbnail_path text,
  is_sensitive boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chk_cloud_channel_posts_content
    check ((message is not null and length(btrim(message)) > 0) or storage_object_id is not null)
);

create index if not exists idx_cloud_channel_posts_channel_created
  on public.cloud_channel_posts (channel_id, created_at asc);

create index if not exists idx_cloud_channel_posts_sender_id
  on public.cloud_channel_posts (sender_id);

create index if not exists idx_cloud_channel_posts_source_file_id
  on public.cloud_channel_posts (source_file_id);

create index if not exists idx_cloud_channel_posts_storage_object_id
  on public.cloud_channel_posts (storage_object_id);

create or replace function public.cloud_try_claim_channel_invite(
  target_invite_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_id uuid;
begin
  update public.cloud_channel_invites
  set used_count = used_count + 1
  where id = target_invite_id
    and (expires_at is null or expires_at > now())
    and used_count < max_uses
  returning id into updated_id;

  return updated_id is not null;
end;
$$;

revoke execute on function public.cloud_try_claim_channel_invite(uuid) from public, anon, authenticated;
grant execute on function public.cloud_try_claim_channel_invite(uuid) to service_role;

-- 13. Access Requests & Sensitive Content Moderation Reports
create table if not exists public.cloud_access_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  avatar_url text,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  reviewed_by uuid references public.cloud_users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cloud_access_requests_status
  on public.cloud_access_requests (status, created_at desc);

create index if not exists idx_cloud_access_requests_reviewed_by
  on public.cloud_access_requests (reviewed_by);

create table if not exists public.cloud_content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.cloud_users(id) on delete set null,
  reporter_email text,
  target_type text not null check (target_type in ('channel_post', 'transfer', 'share_link', 'upload_file')),
  target_id uuid not null,
  reported_user_id uuid references public.cloud_users(id) on delete set null,
  category text not null check (category in ('nsfw', 'violence', 'malware', 'privacy', 'copyright', 'other')),
  details text,
  file_name text,
  status text not null default 'open' check (status in ('open', 'action_taken', 'dismissed')),
  action_note text,
  resolved_by uuid references public.cloud_users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_content_reports_status
  on public.cloud_content_reports (status, created_at desc);

create index if not exists idx_cloud_content_reports_reporter_id
  on public.cloud_content_reports (reporter_id);

create index if not exists idx_cloud_content_reports_reported_user_id
  on public.cloud_content_reports (reported_user_id);

create index if not exists idx_cloud_content_reports_resolved_by
  on public.cloud_content_reports (resolved_by);

create table if not exists public.cloud_blocked_hashes (
  sha256_hash text primary key,
  file_name text,
  reason text,
  blocked_by uuid references public.cloud_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_cloud_blocked_hashes_blocked_by
  on public.cloud_blocked_hashes (blocked_by);

-- 14. Lock down direct anon/client PostgREST access (backend uses SUPABASE_SERVICE_ROLE_KEY)
alter table public.cloud_users enable row level security;
alter table public.cloud_invites enable row level security;
alter table public.cloud_folders enable row level security;
alter table public.cloud_storage_objects enable row level security;
alter table public.cloud_storage_chunks enable row level security;
alter table public.cloud_files enable row level security;
alter table public.cloud_file_versions enable row level security;
alter table public.cloud_upload_sessions enable row level security;
alter table public.cloud_upload_chunks enable row level security;
alter table public.cloud_user_transfers enable row level security;
alter table public.cloud_share_links enable row level security;
alter table public.cloud_channels enable row level security;
alter table public.cloud_channel_members enable row level security;
alter table public.cloud_channel_invites enable row level security;
alter table public.cloud_channel_posts enable row level security;
alter table public.cloud_access_requests enable row level security;
alter table public.cloud_content_reports enable row level security;
alter table public.cloud_blocked_hashes enable row level security;

revoke all on table
  public.cloud_users,
  public.cloud_invites,
  public.cloud_folders,
  public.cloud_storage_objects,
  public.cloud_storage_chunks,
  public.cloud_files,
  public.cloud_file_versions,
  public.cloud_upload_sessions,
  public.cloud_upload_chunks,
  public.cloud_user_transfers,
  public.cloud_share_links,
  public.cloud_channels,
  public.cloud_channel_members,
  public.cloud_channel_invites,
  public.cloud_channel_posts,
  public.cloud_access_requests,
  public.cloud_content_reports,
  public.cloud_blocked_hashes
from anon, authenticated;

-- 15. Private Storage Bucket for compressed WebP thumbnails
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cloud-thumbnails',
  'cloud-thumbnails',
  false,
  524288,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;
