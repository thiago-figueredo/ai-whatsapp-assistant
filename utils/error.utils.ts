export function errorFields(error: unknown) {
  if (!(error instanceof Error)) return { errorMessage: String(error) };

  // The message and the stack header of a failed query hold its values, so the database message replaces them.
  const isQuery = "params" in error;
  const source = isQuery && error.cause instanceof Error ? error.cause : error;

  return {
    errorName: error.name,
    errorMessage: source.message,
    errorStack: error.stack
      ?.split("\n")
      .filter((line) => line.trimStart().startsWith("at "))
      .join("\n"),
  };
}
