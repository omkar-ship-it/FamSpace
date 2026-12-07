import Link from "next/link";

/** Where people (and the app stores) can reach us. One place, so it's easy to change. */
export const CONTACT = "support@bandicoventures.com";
export const UPDATED = "7 December 2026";

/** A plain, readable page for policies and help. */
export function Doc({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-full px-5 py-10 sm:py-16">
      <article className="mx-auto max-w-[680px]">
        <Link href="/" className="inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--brand)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- a 28px svg */}
          <img src="/icon.svg" alt="" width={28} height={28} className="rounded-[8px]" />
          FamCircle
        </Link>
        <h1 className="mt-8 text-[34px] font-bold leading-tight tracking-[-0.02em]">{title}</h1>
        {lead ? <p className="mt-3 text-[17px] leading-relaxed text-[var(--soft)]">{lead}</p> : null}
        <div className="doc mt-8">{children}</div>
        <footer className="mt-14 flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--line)] pt-6 text-[14px] text-[var(--soft)]">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/support">Help</Link>
          <Link href="/delete-account">Delete account</Link>
          <Link href="/child-safety">Child safety</Link>
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </footer>
      </article>
    </main>
  );
}
