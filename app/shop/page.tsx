import { Container, Empty, PageTitle } from "@/components/ui";
import { getShopProducts, shopUrl } from "@/lib/shopify";

export const metadata = { title: "GRAFT Gear" };
export const revalidate = 3600;

export default async function Shop() {
  const products = await getShopProducts(null, 24);
  const url = shopUrl(null);
  return (
    <Container>
      <PageTitle eyebrow="Official merch" title="GRAFT Gear">
        {url && <a href={url} target="_blank" rel="noreferrer" className="btn-primary">Open the store ↗</a>}
      </PageTitle>
      <p className="-mt-4 mb-8 max-w-2xl text-sm text-chalk-dim">Kit, name boards and event merch. Products come straight from the GRAFT Gear Shopify store, so checkout uses Shop Pay, Apple Pay and cards exactly as before.</p>
      {products.length ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {products.map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="card group overflow-hidden">
              {p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt={p.title} className="aspect-square w-full object-cover transition group-hover:scale-105" /> : <div className="aspect-square bg-ink-700" />}
              <div className="p-3"><div className="font-semibold leading-tight">{p.title}</div><div className="mt-1 font-mono text-sm text-chalk-dim">{p.price}</div></div>
            </a>
          ))}
        </div>
      ) : (
        <Empty>Couldn't load products right now. {url && <a href={url} className="accent underline">Visit the store directly</a>}.</Empty>
      )}
    </Container>
  );
}
