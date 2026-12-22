import { describe, expect, it } from "vitest";
import { collaborators } from "@/utils/person/collaborators";
import type { TitleGraph } from "@/utils/person/fetch";

const crew = (id: number, name: string, ...jobs: string[]) => jobs.map((job) => ({ id, name, profile_path: null, job }));
const graph = (id: number, people: TitleGraph["crew"]): TitleGraph => ({ id, mediaType: "movie", cast: [], crew: people, video: null });
const title = (g: TitleGraph) => `film ${g.id}`;

describe("Often with", () => {
  it("counts films together, not jobs: four jobs on one film is one film", () => {
    const { behind } = collaborators([graph(1, crew(7, "Joel", "Director", "Screenplay", "Producer", "Editor")), graph(2, [])], 99, title);
    expect(behind).toEqual([]);
  });

  it("keeps someone who came back, once per film, with the job they did most", () => {
    const { behind } = collaborators(
      [graph(1, crew(8, "Denis", "Director", "Screenplay", "Producer")), graph(2, crew(8, "Denis", "Director"))],
      99,
      title,
    );
    expect(behind).toHaveLength(1);
    expect(behind[0]).toMatchObject({ name: "Denis", count: 2, titles: ["film 1", "film 2"], job: "Director" });
  });
});
