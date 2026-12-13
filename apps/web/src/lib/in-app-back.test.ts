import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  backOrHome,
  noteRoute,
  resetInAppHistoryForTests,
} from "@/lib/in-app-back";

function router() {
  return { back: vi.fn(), push: vi.fn() };
}

describe("backOrHome", () => {
  beforeEach(() => resetInAppHistoryForTests());

  it("goes home on a cold deep link", () => {
    noteRoute("/watch?v=a");
    const r = router();
    backOrHome(r);
    expect(r.push).toHaveBeenCalledWith("/");
    expect(r.back).not.toHaveBeenCalled();
  });

  it("goes back after an in-app navigation", () => {
    noteRoute("/");
    noteRoute("/watch?v=a");
    const r = router();
    backOrHome(r);
    expect(r.back).toHaveBeenCalled();
    expect(r.push).not.toHaveBeenCalled();
  });

  it("re-rendering the same route is not a navigation", () => {
    noteRoute("/watch?v=a");
    noteRoute("/watch?v=a");
    const r = router();
    backOrHome(r);
    expect(r.push).toHaveBeenCalledWith("/");
  });
});
