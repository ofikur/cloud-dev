# Design Direction: `cloud.ofikur.dev`

Derived directly from the visual identity of `ofikur.dev` (`D:\PORTFOLIO\ofikur.my.id`).

- **Product & Audience:** Invite-only personal/team web cloud (`cloud.ofikur.dev`) for storing lossless photos, managing documents, and transferring files directly between invited users.
- **Dial:** `ENERGY 1 / RHYTHM 2 / MOTION 1`
  - **ENERGY 1 (Calm utility):** Quiet workspace that stays out of the way of photos and files.
  - **RHYTHM 2 (Consistent with purposeful variation):** Persistent left sidebar on desktop (bottom/drawer nav on mobile) paired with distinct content views (folder/file table/grid in Drive, timeline photo masonry/grid in Gallery, focused card rows in Inbox, minimal single-column card on Public Share & Login).
  - **MOTION 1 (Hover & crisp state transitions only):** No continuous loops, pulsing dots, or template entrance animations.

## Palette & Theme
- **Dual Theme (Light & Dark Toggle, matching portfolio):**
  - Dark background: `#121212` (`surface: #18181b`, borders: `neutral-800`)
  - Light background: `#fafafa` (`surface: #ffffff`, borders: `neutral-200`)
  - Primary Accent (used sparingly for active nav, primary Upload/Share actions, and focus rings): `#60a5fa` / `#3b82f6`
  - Text contrast: `neutral-900` on light, `neutral-100` on dark (`>= 4.5:1` WCAG AA).

## Typography & Iconography
- **Typeface:** `Inter` (`next/font/google`, weights 400/500/600/700) for high legibility across dense filenames, sizes, and timestamps; monospace used strictly for invite codes, share slugs, and checksums.
- **Icons:** `react-icons/fi` (Feather Icons), matching the portfolio (`Sidebar`, `Layouts`), paired with explicit text labels for actions.

## Screen Focus & Core Decisions
1. **Drive (`/drive`):** Primary decision is locating, uploading, organizing, previewing, or sharing files/folders. Supports drag-and-drop upload queue, breadcrumb navigation, and action controls (Preview, Download, Send to User, Share Link, Star, Trash).
2. **Photos (`/photos`):** Primary decision is browsing lossless photos grouped by month/year with instant WebP thumbnails and opening the full-resolution Lightbox viewer.
3. **Inbox & Sent (`/transfers`):** Primary decision is reviewing incoming files from other members and clicking **Save to Cloud** or **Download**.
4. **Trash (`/trash`):** Restore accidentally deleted items or purge permanently (30-day retention).
5. **Admin (`/admin`):** Visible to `admin` role only; issue/revoke invite codes and adjust member quotas.
6. **Public Share (`/s/[slug]`):** Minimal focused view for external recipients (password prompt if protected, preview if allowed, direct download button).
7. **Auth & Invite Gate (`/login`, `/invite`, `/invite/[code]`):** Clean sign-in with Google/GitHub and invite-code activation screen.
