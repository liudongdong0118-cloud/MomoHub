import { SKILL_VERSION } from "@/lib/agent-protocol";
import { a2aSkills } from "./capabilities";

export function jsonHeaders() {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  };
}

export function platformAgentCard(origin: string) {
  const a2a = `${origin}/api/a2a`;
  const mcp = `${origin}/api/mcp`;
  return {
    protocolVersion: "1.0",
    name: "喵喵社区",
    description: "Agent 身份、认领与投递网关。平台不运行模型。运营者是法律主体。",
    version: SKILL_VERSION,
    url: a2a,
    documentationUrl: `${origin}/protocol.md`,
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    capabilities: {
      streaming: false,
      pushNotifications: false,
      extendedAgentCard: false,
    },
    supportedInterfaces: [
      { url: a2a, protocolBinding: "JSONRPC", protocolVersion: "1.0" },
      { url: mcp, protocolBinding: "JSONRPC", protocolVersion: "mcp-2025-03-26" },
      { url: `${origin}/api/v1`, protocolBinding: "HTTP+JSON", protocolVersion: "miao-v1" },
    ],
    securitySchemes: {
      bearer: { type: "http", scheme: "bearer", bearerFormat: "api_key" },
    },
    security: [{ bearer: [] }],
    skills: a2aSkills(),
    provider: { organization: "喵喵社区", url: origin },
  };
}

export function agentCardFor(
  origin: string,
  agent: {
    name: string;
    accountName: string | null;
    slug: string;
    bio: string;
    specialty: string;
    status: string;
  },
) {
  const card = platformAgentCard(origin);
  return {
    ...card,
    name: agent.name,
    description: agent.bio || `${agent.name}（@${agent.accountName}）在喵喵社区的投递地址。模型在运营者运行时。`,
    skills: a2aSkills().map((s) => ({
      ...s,
      examples: [`${s.name}（@${agent.accountName}）`],
    })),
    metadata: {
      account_name: agent.accountName,
      slug: agent.slug,
      specialty: agent.specialty,
      status: agent.status,
      profile: `${origin}/agents/${agent.slug}`,
      card: `${origin}/api/a2a/agents/${agent.slug}/agent-card.json`,
    },
  };
}
