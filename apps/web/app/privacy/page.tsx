import Link from "next/link";
import type { Metadata } from "next";

import CloudODevLogo from "@/components/CloudODevLogo";

export const metadata: Metadata = {
  title: "Kebijakan Privasi - CloudODev",
  description: "Kebijakan Privasi layanan penyimpanan CloudODev (cloud.ofikur.dev).",
};

export default function PrivacyPolicyPage() {
  const contactEmail = process.env.NEXT_PUBLIC_AUTHOR_EMAIL || "admin@ofikur.dev";

  return (
    <main className="min-h-screen bg-[#f8fafd] px-4 py-10 text-neutral-900 dark:bg-[#131314] dark:text-neutral-100">
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#1b1b1d] sm:p-10">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-5 dark:border-neutral-800">
          <Link href="/login">
            <CloudODevLogo size="md" showSubtitle />
          </Link>
          <div className="flex items-center gap-3 text-xs font-medium">
            <Link
              href="/terms"
              className="text-blue-700 hover:underline dark:text-blue-400"
            >
              Ketentuan Layanan
            </Link>
            <Link
              href="/login"
              className="rounded-full border border-neutral-300 px-3.5 py-2 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
            >
              Masuk
            </Link>
          </div>
        </header>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Kebijakan Privasi CloudODev
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Terakhir diperbarui: 17 Desember 2026
          </p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            1. Data yang Kami Kumpulkan
          </h2>
          <p>
            CloudODev (diakses melalui <code>cloud.ofikur.dev</code>) menggunakan autentikasi Google OAuth khusus undangan dan persetujuan admin. Saat Anda masuk, kami menyimpan informasi profil dasar Google berupa alamat email, nama tampilan, dan URL foto profil. Jika akun Anda belum terdaftar, catatan permintaan akses (termasuk alasan yang Anda kirimkan) disimpan untuk ditinjau admin.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            2. Penyimpanan File, Enkripsi, dan Metadata
          </h2>
          <p>
            File yang Anda unggah dibagi menjadi beberapa bagian dan dienkripsi menggunakan AES-256-GCM sebelum disimpan ke infrastruktur chunk backend. Metadata file (nama, tipe MIME, ukuran, struktur folder, aktivitas upload, serta pratinjau thumbnail terkompresi di bucket privat) disimpan pada basis data terproteksi agar tampilan Drive, Foto, Channel, dan Kiriman dapat bekerja cepat.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            3. Berbagi File, Channel, dan Moderasi Keamanan
          </h2>
          <p>
            File bersifat privat secara default kecuali Anda membagikannya secara eksplisit melalui fitur <strong>Kiriman</strong>, <strong>Channel Publik</strong> (khusus anggota yang diundang), atau <strong>Link Publik</strong>. Untuk mencegah penyebaran konten sensitif, berbahaya, atau melanggar hukum, laporan pengguna serta catatan tautan publik/channel dapat ditinjau oleh pengelola sistem untuk pencabutan akses dan pemblokiran akun.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            4. Penghapusan & Retensi Data
          </h2>
          <p>
            Anda dapat memindahkan file atau folder ke Sampah dan menghapusnya secara permanen kapan saja. Item di Sampah akan dibersihkan secara berkala sesuai jadwal retensi sistem (30 hari).
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            5. Kontak Pengelola
          </h2>
          <p>
            Untuk permintaan penghapusan akun, pertanyaan privasi, atau pelaporan penyalahgunaan, hubungi pengelola melalui email:{" "}
            <a
              href={`mailto:${contactEmail}`}
              className="font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              {contactEmail}
            </a>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
