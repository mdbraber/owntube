// The part of jsdom the PO token minter uses. @types/jsdom pulls the DOM
// library into the whole package (its fetch types then clash with undici's).
declare module "jsdom" {
  export class JSDOM {
    constructor(
      html?: string,
      options?: {
        url?: string;
        referrer?: string;
        userAgent?: string;
        runScripts?: "dangerously" | "outside-only";
        pretendToBeVisual?: boolean;
      },
    );
    readonly window: unknown;
  }
}
