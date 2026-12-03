import { Parser } from "youtubei.js";

type ParserError = Parameters<
  Parameters<typeof Parser.setParserErrorHandler>[0]
>[0];

/** One line for a node youtubei.js could not parse (it skips the node and carries on). */
export function describeParserError(error: ParserError): string {
  const what = `youtubei.js parser: ${error.error_type} at ${error.classname}`;
  switch (error.error_type) {
    case "parse":
      return `${what}: ${error.error instanceof Error ? error.error.message : String(error.error)}`;
    case "typecheck":
      return `${what}: expected ${[error.expected].flat().join(" | ")}`;
    case "mutation_data_invalid":
      return `${what}: ${error.failed}/${error.total} items`;
    default:
      return what;
  }
}

/**
 * Replaces youtubei.js's parser warnings, which print the whole raw node (often
 * hundreds of lines) for every shelf it does not know, such as YouTube's
 * shopping and ticket shelves, and bury real errors in the log. Each kind of
 * failure is logged once per process, as one line.
 */
export function quietParserErrors(log: (line: string) => void): void {
  Parser.setParserErrorHandler(onceEach(log));
}

/** The handler: logs the first failure of each kind (error type and node). */
export function onceEach(
  log: (line: string) => void,
): (error: ParserError) => void {
  const seen = new Set<string>();
  return (error) => {
    const key = `${error.error_type}:${error.classname}`;
    if (seen.has(key)) return;
    seen.add(key);
    log(`${describeParserError(error)} (skipped; further ones not logged)`);
  };
}
