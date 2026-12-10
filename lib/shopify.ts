import "server-only";

// Pulls products from a Shopify store's public storefront JSON. Checkout happens on
// Shopify itself, so athletes pay with Shop Pay / Apple Pay as they do today.

export interface ShopProduct {
  id: number;
  title: string;
  url: string;
  image: string | null;
  price: string;
}

export async function getShopProducts(domain: string | null | undefined, limit = 8): Promise<ShopProduct[]> {
  const d = (domain || process.env.SHOPIFY_STORE_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!d) return [];
  try {
    const res = await fetch(`https://${d}/products.json?limit=${limit}`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const data = (await res.json()) as { products: Array<{ id: number; title: string; handle: string; images: { src: string }[]; variants: { price: string }[] }> };
    return data.products.map((p) => ({
      id: p.id,
      title: p.title,
      url: `https://${d}/products/${p.handle}`,
      image: p.images[0]?.src ?? null,
      price: p.variants[0]?.price ? `£${Number(p.variants[0].price).toFixed(2).replace(/\.00$/, "")}` : "",
    }));
  } catch {
    return [];
  }
}

export function shopUrl(domain: string | null | undefined) {
  const d = domain || process.env.SHOPIFY_STORE_DOMAIN;
  return d ? `https://${d.replace(/^https?:\/\//, "")}` : null;
}
