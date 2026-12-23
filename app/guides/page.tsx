import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { LcarsBar } from "@/components/ui/lcars";
import { blogCanonical, blogOrigin } from "@/lib/blog/config";
import { blogKindLabel } from "@/lib/blog/kind";
import { allPublished } from "@/lib/blog/repo";
import { publishedGuides } from "@/lib/guides/load";
import { AMAZON_ASSOCIATES_DISCLOSURE } from "@/lib/shop/sections";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Guides",
  description: "Space gift guides, how-tos, and explainers from Spock's Resale Shop, plus Amazon Picks.",
  alternates: { canonical: "/guides" },
  openGraph: { title: "Guides | Spock's Resale Shop", description: "Space gift guides, how-tos, and explainers from Spock's Resale Shop.", url: "/guides", type: "website" },
};

const fmt = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric" }).format(d) : "";

export default async function GuidesIndex() {
  const [guides, posts] = await Promise.all([publishedGuides(), allPublished()]);
  const hasContent = guides.length > 0 || posts.length > 0;

  return (
    <div>
      <header className="mb-8">
        <p className="dim mb-4 text-sm" data-testid="amazon-disclosure">{AMAZON_ASSOCIATES_DISCLOSURE}</p>
        <LcarsBar className="mb-6 max-w-[200px]" />
        <p className="t-eyebrow mb-2">Guides</p>
        <h1 className="t-h1">Gift guides, how-tos &amp; picks</h1>
        <p className="t-lead mt-3 max-w-2xl">
          Published guides from the SpockShop blog: space gifts, Star Trek finds, stargazing, and more. Each one opens on the blog.
        </p>
      </header>

      {guides.length ? (
        <section aria-labelledby="shop-guides-title" className="mb-10">
          <h2 id="shop-guides-title" className="t-h2 mb-4">Shop guides</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {guides.map((g) => (
              <li key={g.slug} className="card p-5">
                <h3 className="text-lg font-semibold"><Link href={`/guides/${g.slug}`} className="stretched">{g.title}</Link></h3>
                {g.description ? <p className="muted mt-2 text-sm">{g.description}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {posts.length ? (
        <section aria-labelledby="blog-guides-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 id="blog-guides-title" className="t-h2">From the blog</h2>
            <a href={blogOrigin()} className="btn btn-outline text-sm">Visit the blog</a>
          </div>
          <ul className="grid gap-4 md:grid-cols-2" data-testid="guides-blog-list">
            {posts.map((p) => (
              <li key={p.id} className="card relative flex h-full flex-col p-5">
                <p className="dim text-xs uppercase tracking-wide">
                  {blogKindLabel(p.kind)}
                  {p.publishedAt ? <> · <time dateTime={p.publishedAt.toISOString()}>{fmt(p.publishedAt)}</time></> : null}
                </p>
                <h3 className="mt-2 text-lg font-semibold leading-snug">
                  <a href={blogCanonical(p.slug)} className="stretched">{p.title}</a>
                </h3>
                <p className="muted mt-2 text-sm">{p.description}</p>
                <p className="mt-auto pt-4 text-sm font-semibold text-[var(--sky)]">Read the guide →</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {hasContent ? (
        <aside className="panel mt-10 p-6 sm:p-8">
          <p className="t-eyebrow">Amazon Picks</p>
          <h2 className="t-h3 mt-2">Looking for a specific find?</h2>
          <p className="muted mt-2 max-w-2xl text-sm">Today&apos;s Amazon Pick and the full Amazon Picks list live in the shop. Live long and prosper.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/shop?tab=amazon" className="btn btn-primary">Browse Amazon Picks</Link>
            <a href={blogOrigin()} className="btn btn-outline">More from the blog</a>
          </div>
        </aside>
      ) : (
        <EmptyState title="Guides are on the way" body="We're writing our first gift guides." actions={[{ href: "/shop?tab=amazon", label: "Browse Amazon Picks" }]} />
      )}
    </div>
  );
}
