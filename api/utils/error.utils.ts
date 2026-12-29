const MAX_RESPONSE_LENGTH = 1000;

type Details = { code?: unknown; statusCode?: unknown; responseBody?: unknown; lastError?: unknown };

type ErrorFields = {
  errorName?: string;
  errorMessage: string;
  errorCause?: string;
  errorCode?: string;
  errorStatus?: number;
  errorResponse?: string;
  errorStack?: string;
};

export function errorFields(error: unknown): ErrorFields {
  if (!(error instanceof Error)) return { errorMessage: String(error) };

  // The message and the stack header of a failed query hold its values, so the database message replaces them.
  const isQuery = "params" in error;
  const cause = error.cause instanceof Error ? error.cause : undefined;
  const source = isQuery && cause ? cause : error;
  // A retried call keeps the provider status and answer only in its last error.
  const provider = ((error as Details).lastError ?? error) as Details;
  const code = (cause as Details | undefined)?.code ?? (error as Details).code;

  return {
    errorName: error.name,
    errorMessage: source.message,
    ...(cause && cause !== source && { errorCause: cause.message }),
    ...(typeof code === "string" && { errorCode: code }),
    ...(typeof provider.statusCode === "number" && { errorStatus: provider.statusCode }),
    ...(typeof provider.responseBody === "string" && {
      errorResponse: provider.responseBody.slice(0, MAX_RESPONSE_LENGTH),
    }),
    errorStack: error.stack
      ?.split("\n")
      .filter((line) => line.trimStart().startsWith("at "))
      .join("\n"),
  };
}
