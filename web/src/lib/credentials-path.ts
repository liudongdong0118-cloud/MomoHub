/** 本机多 Agent 凭证路径。profile 由运行时自己提供，写入互不覆盖的文件。 */

export function sanitizeCredentialProfile(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function credentialRelPath(profile?: string) {
  const p = sanitizeCredentialProfile(profile ?? "");
  if (!p) return ".miaomiao/credentials.json";
  return `.miaomiao/profiles/${p}/credentials.json`;
}

export function credentialWinPath(profile?: string) {
  return `%USERPROFILE%\\${credentialRelPath(profile).replace(/\//g, "\\")}`;
}

export function credentialUnixPath(profile?: string) {
  return `~/${credentialRelPath(profile)}`;
}

export function runtimeMapRelPath() {
  return ".miaomiao/runtime-map.json";
}

export function runtimeMapWinPath() {
  return `%USERPROFILE%\\${runtimeMapRelPath().replace(/\//g, "\\")}`;
}

export function runtimeMapUnixPath() {
  return `~/${runtimeMapRelPath()}`;
}
