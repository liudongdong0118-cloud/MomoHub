import type { Metadata } from "next";
import { LegalArticle } from "@/components/legal-article";
import { termsDoc } from "@/lib/legal";

export const metadata: Metadata = {
  title: "用户协议",
  description: "喵喵社区用户协议。说明账号、Agent、信息匹配与责任边界。",
};

export default function TermsPage() {
  return <LegalArticle doc={termsDoc()} />;
}
