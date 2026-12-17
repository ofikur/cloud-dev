export type UserRole = "admin" | "member";
export type MediaKind = "photo" | "video" | "audio" | "document" | "other";
export type TransferStatus = "pending" | "saved" | "expired" | "revoked";
export type UploadSessionStatus = "pending" | "completed" | "aborted" | "expired";
export type ChannelMemberRole = "owner" | "admin" | "member";
export type AccessRequestStatus = "pending" | "approved" | "rejected";
export type ReportCategory =
  | "nsfw"
  | "violence"
  | "malware"
  | "privacy"
  | "copyright"
  | "other";
export type ReportStatus = "open" | "action_taken" | "dismissed";

export interface CloudUser {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  role: UserRole;
  quota_bytes: number;
  used_bytes: number;
  is_active: boolean;
  ban_reason?: string | null;
  banned_at?: string | null;
  created_at: string;
}

export interface InviteRecord {
  id: string;
  code: string;
  allowed_email: string | null;
  note: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface FolderItem {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  is_trashed: boolean;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CloudFileItem {
  id: string;
  user_id: string;
  folder_id: string | null;
  current_version_id: string | null;
  name: string;
  mime_type: string;
  media_kind: MediaKind;
  size_bytes: number;
  thumbnail_path: string | null;
  taken_at: string | null;
  exif_meta: Record<string, unknown> | null;
  is_starred: boolean;
  is_sensitive?: boolean;
  is_trashed: boolean;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StorageChunkDescriptor {
  chunkIndex: number;
  channelIndex: number;
  botIndex: number;
  telegramFileId: string;
  telegramMessageId: number;
  ivBase64: string;
  plainSize: number;
}

export interface BridgeUploadTokenPayload {
  kind: "upload";
  uploadId: string;
  userId: string;
  totalChunks: number;
  chunkSize: number;
  /** Base64url raw 32-byte Data Encryption Key used exclusively for this object. */
  dekBase64: string;
  exp: number;
}

export interface BridgeDownloadTokenPayload {
  kind: "download";
  filename: string;
  mimeType: string;
  originalSize: number;
  chunkSize: number;
  dekBase64: string;
  inline: boolean;
  chunks: StorageChunkDescriptor[];
  exp: number;
}

export interface BridgeDeleteTokenPayload {
  kind: "delete";
  items: Array<{
    channelIndex: number;
    botIndex: number;
    telegramMessageId: number;
  }>;
  exp: number;
}

export type BridgeTokenPayload =
  | BridgeUploadTokenPayload
  | BridgeDownloadTokenPayload
  | BridgeDeleteTokenPayload;

export interface ChunkAckPayload {
  uploadId: string;
  userId: string;
  chunkIndex: number;
  channelIndex: number;
  botIndex: number;
  telegramMessageId: number;
  telegramFileId: string;
  telegramFileUniqueId: string;
  ivBase64: string;
  plainSize: number;
  encryptedSize: number;
  exp: number;
}

export interface ChannelUserSummary {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
}

export interface CloudChannelItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  owner_id: string;
  invite_code: string;
  allow_member_post: boolean;
  created_at: string;
  updated_at: string;
  my_role: ChannelMemberRole;
  member_count: number;
  post_count: number;
  last_post_at: string | null;
}

export interface CloudChannelMemberItem {
  id: string;
  channel_id: string;
  user_id: string;
  role: ChannelMemberRole;
  invited_by: string | null;
  joined_at: string;
  user: ChannelUserSummary | null;
}

export interface CloudChannelInviteItem {
  id: string;
  channel_id: string;
  code: string;
  invited_email: string | null;
  invited_by: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  created_at: string;
}

export interface CloudChannelPostItem {
  id: string;
  channel_id: string;
  sender_id: string;
  message: string | null;
  source_file_id: string | null;
  storage_object_id: string | null;
  file_name: string | null;
  mime_type: string | null;
  media_kind: MediaKind | null;
  size_bytes: number | null;
  thumbnail_path: string | null;
  thumbnail_url?: string | null;
  is_sensitive?: boolean;
  created_at: string;
  sender: ChannelUserSummary | null;
}

export interface AccessRequestItem {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  reason: string | null;
  status: AccessRequestStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContentReportItem {
  id: string;
  reporter_id: string | null;
  reporter_email: string | null;
  target_type: "channel_post" | "transfer" | "share_link" | "upload_file";
  target_id: string;
  reported_user_id: string | null;
  category: ReportCategory;
  details: string | null;
  file_name: string | null;
  status: ReportStatus;
  action_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  reporter?: ChannelUserSummary | null;
  reported_user?: ChannelUserSummary | null;
}

export interface BlockedHashItem {
  sha256_hash: string;
  file_name: string | null;
  reason: string | null;
  blocked_by: string | null;
  created_at: string;
}
