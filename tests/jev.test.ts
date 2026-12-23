import { describe, expect, it } from "vitest";
import { createJev } from "../evals/jev";
import { answersResponse, createClientDeps, failure, questions } from "./jev.utils";

describe("jev", () => {
  it("send the state with one noul question for each name and return the probabilities", async () => {
    const deps = createClientDeps(answersResponse(0.9, 0.1));

    expect(await createJev(deps)({ reply: "oi" }, questions)).toEqual({ facts: 0.9, tone: 0.1 });

    const [url, init] = deps.fetch.mock.calls[0]!;
    expect(url).toBe("https://opencode.ai/inference/systemone/v1/systemone");
    expect(init.headers).toMatchObject({ authorization: "Bearer jev-key" });
    expect(JSON.parse(init.body as string)).toEqual({
      model: "jev-1.13-free",
      state: { reply: "oi" },
      questions: {
        facts: { type: "noul", instructions: "Is it true?" },
        tone: { type: "noul", instructions: "Is it polite?" },
      },
    });
  });

  it("wait for the time the server asks and try again after a rate limit", async () => {
    const deps = createClientDeps(failure(429, { "retry-after": "3" }), answersResponse(1, 1));

    expect(await createJev(deps)({}, questions)).toEqual({ facts: 1, tone: 1 });
    expect(deps.sleep).toHaveBeenCalledWith(3_000);
  });

  it("fail at once when the server asks for a long wait", async () => {
    const deps = createClientDeps(failure(429, { "retry-after": "4125" }));

    await expect(createJev(deps)({}, questions)).rejects.toThrow("429");
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it("send no request while the long wait of the server is not over", async () => {
    let time = 0;
    const deps = { ...createClientDeps(failure(429, { "retry-after": "4125" }), answersResponse(1, 1)), now: () => time };
    const jev = createJev(deps);

    await expect(jev({}, questions)).rejects.toThrow("429");
    await expect(jev({}, questions)).rejects.toThrow("4125 s");
    expect(deps.fetch).toHaveBeenCalledTimes(1);

    time = 4_125_000;
    expect(await jev({}, questions)).toEqual({ facts: 1, tone: 1 });
  });

  it("stop after two retries", async () => {
    const deps = createClientDeps(failure(529), failure(529), failure(529));

    await expect(createJev(deps)({}, questions)).rejects.toThrow("529");
    expect(deps.fetch).toHaveBeenCalledTimes(3);
  });

  it("not retry a rejected key", async () => {
    const deps = createClientDeps(failure(401));

    await expect(createJev(deps)({}, questions)).rejects.toThrow("401");
    expect(deps.fetch).toHaveBeenCalledTimes(1);
  });

  it("reject an answer without every question", async () => {
    const deps = createClientDeps(Response.json({ answers: { facts: { noul: 1 } } }));

    await expect(createJev(deps)({}, questions)).rejects.toThrow();
  });
});
