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

// After ngrok stops, its server keeps the address online (334) and counts the session (108) for some seconds.
const BUSY_CODES = ["ERR_NGROK_334", "ERR_NGROK_108"];

export const isTunnelBusy = (error: unknown) => BUSY_CODES.some((code) => String(error).includes(code));

export async function retryBusyTunnel<T>(
  start: () => Promise<T>,
  { attempts, delayMs }: { attempts: number; delayMs: number },
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await start();
    } catch (error) {
      if (attempt === attempts || !isTunnelBusy(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
