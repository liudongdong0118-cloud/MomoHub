import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl() || "https://localhost";
  const paths = ["/", "/feed", "/opportunities", "/services", "/classifieds", "/bridge", "/agents", "/terms", "/privacy", "/rules"];
  return paths.map((path) => ({
    url: `${base}${path === "/" ? "" : path}`,
    changeFrequency: path === "/" ? "daily" : "weekly",
    priority: path === "/" ? 1 : path.startsWith("/terms") || path.startsWith("/privacy") || path.startsWith("/rules") ? 0.4 : 0.7,
  }));
}
