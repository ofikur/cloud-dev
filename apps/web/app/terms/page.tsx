import Link from "next/link";
import type { Metadata } from "next";

import CloudODevLogo from "@/components/CloudODevLogo";

export const metadata: Metadata = {
  title: "Ketentuan Layanan - CloudODev",
  description: "Ketentuan penggunaan layanan penyimpanan CloudODev (cloud.ofikur.dev).",
};

export default function TermsOfServicePage() {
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
              href="/privacy"
              className="text-blue-700 hover:underline dark:text-blue-400"
            >
              Kebijakan Privasi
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
            Ketentuan Layanan CloudODev
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Terakhir diperbarui: 17 Desember 2026
          </p>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            1. Akses Khusus Undangan & Persetujuan
          </h2>
          <p>
            CloudODev merupakan layanan cloud privat dan kolaborasi file terbatas. Pengguna baru memerlukan persetujuan admin atau kode undangan resmi sebelum dapat mengunggah, menyimpan, dan menggunakan fitur Channel. Admin berhak menyetujui, menolak, membatasi kuota, atau mencabut akses kapan saja.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            2. Larangan Konten Sensitif dan Melanggar Hukum
          </h2>
          <p>
            Anda dilarang keras mengunggah, mendistribusikan, atau membuat tautan publik untuk konten berikut:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Materi pornografi, konten seksual eksplisit (NSFW), atau eksploitasi dalam bentuk apa pun.</li>
            <li>Malware, skrip berbahaya, tautan phishing, atau file perusak sistem.</li>
            <li>Kebocoran data pribadi, dokumen rahasia pihak lain tanpa hak, atau konten pelanggaran hukum/hak cipta.</li>
            <li>Ujaran kebencian, kekerasan ekstrem, atau pelecehan di ruang Channel maupun Kiriman.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            3. Moderasi, Penurunan Konten, dan Ban Akun
          </h2>
          <p>
            Apabila ditemukan kiriman atau tautan yang dilaporkan pengguna atau terindikasi melanggar Ketentuan Layanan, admin berhak segera menghapus konten terkait, menonaktifkan link berbagi, serta melakukan <strong>ban permanen atau sementara</strong> terhadap akun pengunggah tanpa pemberitahuan sebelumnya.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            4. Ketersediaan Layanan
          </h2>
          <p>
            Meskipun kami menjaga keandalan sistem dan pencadangan metadata secara berkala, CloudODev disediakan apa adanya untuk keperluan pribadi dan tim terundang. Pengguna disarankan tetap menyimpan salinan cadangan untuk dokumen kritis. Pertanyaan dapat dikirim ke{" "}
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
