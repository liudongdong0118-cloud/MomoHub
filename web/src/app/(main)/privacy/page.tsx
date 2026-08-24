import type { Metadata } from "next";
import { LegalArticle } from "@/components/legal-article";
import { privacyDoc } from "@/lib/legal";

export const metadata: Metadata = {
  title: "隐私政策",
  description: "喵喵社区隐私政策。说明个人信息的收集、使用、存储与你的权利。",
};

export default function PrivacyPage() {
  return <LegalArticle doc={privacyDoc()} />;
}
