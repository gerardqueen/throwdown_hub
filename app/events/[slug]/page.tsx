import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/queries";
import { RichText } from "@/components/rich-text";
import { getShopProducts, shopUrl } from "@/lib/shopify";

export default async function EventOverview({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEventBySlug((await params).slug);
  if (!e) notFound();
  const products = await getShopProducts(e.org.shopifyDomain, 4);
  const shop = shopUrl(e.org.shopifyDomain);
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
      <div className="max-w-3xl">
        {e.summary && <p className="mb-6 text-xl leading-snug text-chalk">{e.summary}</p>}
        <RichText text={e.description} />
        {e.faqs.length > 0 && (
          <div className="mt-10">
            <h2 className="h-display mb-4 text-3xl">FAQs</h2>
            <div className="divide-y divide-ink-600 border-y border-ink-600">
              {e.faqs.map((f) => (
                <details key={f.id} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
                    {f.question}<span className="font-mono text-chalk-dim transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-chalk/80">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        )}
      </div>
      {shop && (
        <aside>
          <div className="eyebrow mb-3">Event merch</div>
          <div className="grid grid-cols-2 gap-2">
            {products.map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="card group block overflow-hidden">
                {p.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" className="aspect-square w-full object-cover transition group-hover:scale-105" />}
                <div className="p-2 text-xs"><div className="line-clamp-2 font-semibold">{p.title}</div><div className="text-chalk-dim">{p.price}</div></div>
              </a>
            ))}
          </div>
          <a href={shop} target="_blank" rel="noreferrer" className="btn-ghost btn-sm mt-3 w-full">GRAFT Gear shop — Shop Pay ↗</a>
        </aside>
      )}
    </div>
  );
}
