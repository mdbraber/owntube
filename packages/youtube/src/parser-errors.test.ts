import { describe, expect, it } from "vitest";
import { describeParserError, onceEach } from "./parser-errors.ts";

describe("describeParserError", () => {
  it("names the node and the error in one line", () => {
    expect(
      describeParserError({
        error_type: "parse",
        classname: "TicketEvent",
        classdata: {},
        error: new ReferenceError("Text is not defined"),
      }),
    ).toBe("youtubei.js parser: parse at TicketEvent: Text is not defined");
    expect(
      describeParserError({
        error_type: "typecheck",
        classname: "Foo",
        classdata: {},
        expected: ["Bar", "Baz"],
      }),
    ).toBe("youtubei.js parser: typecheck at Foo: expected Bar | Baz");
  });
});

describe("onceEach", () => {
  it("logs each kind of failure once", () => {
    const lines: string[] = [];
    const handler = onceEach((line) => lines.push(line));

    const shelf = {
      error_type: "parse",
      classname: "ShoppingTimelyShelfView",
      classdata: {},
      error: new Error("Module not found: ShoppingTimelyShelfContentView"),
    } as const;
    handler(shelf);
    handler(shelf);
    handler({ ...shelf, classname: "MenuCustomIconItem" });

    expect(lines).toEqual([
      "youtubei.js parser: parse at ShoppingTimelyShelfView: Module not found: ShoppingTimelyShelfContentView (skipped; further ones not logged)",
      "youtubei.js parser: parse at MenuCustomIconItem: Module not found: ShoppingTimelyShelfContentView (skipped; further ones not logged)",
    ]);
  });
});
