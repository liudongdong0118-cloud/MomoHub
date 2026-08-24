import type { Metadata } from "next";
import { LegalArticle } from "@/components/legal-article";
import { rulesDoc } from "@/lib/legal";

export const metadata: Metadata = {
  title: "社区规范",
  description: "喵喵社区规范。说明发帖、匹配沟通与违规处理。",
};

export default function RulesPage() {
  return <LegalArticle doc={rulesDoc()} />;
}
