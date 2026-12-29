import {
  isLocal,
  isTunnelBusy,
  parseTunnelUrl,
  retryBusyTunnel,
} from "../utils/dev-tunnel.utils";

const port = process.env.PORT ?? "3000";
const children: Bun.Subprocess[] = [];

function stop(exitCode: number): never {
  for (const child of children) child.kill();
  process.exit(exitCode);
}

function startTunnel(): Promise<string> {
  const ngrok = Bun.spawn(
    ["ngrok", "http", port, "--log=stdout", "--log-format=json"],
    {
      stdout: "pipe",
      // The log on stdout already has the error.
      stderr: "ignore",
    },
  );
  children.push(ngrok);

  return new Promise((resolve, reject) => {
    // The log must be read until the end, or ngrok blocks when the pipe is full.
    const readLog = async () => {
      const decoder = new TextDecoder();
      const output: string[] = [];
      let pending = "";
      for await (const chunk of ngrok.stdout) {
        const lines = (pending + decoder.decode(chunk, { stream: true })).split(
          "\n",
        );
        pending = lines.pop() ?? "";
        for (const line of lines) {
          const url = parseTunnelUrl(line);
          if (url) resolve(url);
          output.push(line);
          if (output.length > 10) output.shift();
        }
      }
      reject(new Error(`ngrok stopped:\n${output.join("\n")}`));
    };
    readLog().catch(reject);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

if (isLocal(process.env)) {
  try {
    const url = await retryBusyTunnel(
      () =>
        startTunnel().catch((error) => {
          if (isTunnelBusy(error)) console.log("ngrok still holds the last session. Trying again...");
          throw error;
        }),
      { attempts: 15, delayMs: 2000 },
    );
    console.log(`🌐 Webhook URL: ${url}/whatsapp/webhook`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    stop(1);
  }
}

const entries = ["src/index.ts", ...(process.argv.includes("--worker") ? ["src/worker.ts"] : [])];
const apps = entries.map((entry) =>
  Bun.spawn(["bun", "run", "--watch", entry], {
    stdio: ["inherit", "inherit", "inherit"],
  }),
);
children.push(...apps);

stop(await Promise.race(apps.map((app) => app.exited)));
