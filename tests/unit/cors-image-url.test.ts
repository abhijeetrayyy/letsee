import { describe, expect, it } from "vitest";
import { corsImageUrl } from "@/utils/imageUrl";

describe("corsImageUrl", () => {
  it("gives a TMDB image its own cache entry for cross-origin loads", () => {
    expect(corsImageUrl("https://image.tmdb.org/t/p/w342/abc.jpg")).toBe("https://image.tmdb.org/t/p/w342/abc.jpg?cors");
    expect(corsImageUrl("https://image.tmdb.org/t/p/w342/abc.jpg?x=1")).toBe("https://image.tmdb.org/t/p/w342/abc.jpg?x=1&cors");
  });
  it("leaves every other URL alone", () => {
    expect(corsImageUrl("/avatar.svg")).toBe("/avatar.svg");
    expect(corsImageUrl("https://example.supabase.co/storage/v1/a.png")).toBe("https://example.supabase.co/storage/v1/a.png");
  });
});
