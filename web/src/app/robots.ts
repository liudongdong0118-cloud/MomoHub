import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  const sitemap = appUrl() ? `${appUrl()}/sitemap.xml` : undefined;
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap,
  };
}
