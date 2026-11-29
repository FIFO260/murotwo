import type { MetadataRoute } from "next";

/** Private app — nothing to crawl (plan F5.5 §3; X-Robots-Tag and metadata say the same). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
