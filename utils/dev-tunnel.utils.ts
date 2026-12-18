export function isLocal(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV !== "production";
}

export function parseTunnelUrl(logLine: string): string | undefined {
  try {
    const record = JSON.parse(logLine);
    return record.msg === "started tunnel" ? record.url : undefined;
  } catch {
    return undefined;
  }
}
