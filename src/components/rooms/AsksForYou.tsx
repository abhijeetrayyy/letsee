"use client";

import { useState } from "react";
import useSWR from "swr";
import AnswerSheet from "@components/ds/AnswerSheet";
import { WaitingCard, dayOf } from "@components/home/v2/WaitingCards";
import { darkPill } from "@components/home/v2/parts";
import { fetchAsksForMe, type AskForMe } from "@/lib/db/asks";

/**
 * Your people asking for a film (migration 110), on Home under Waiting on
 * you: who asks, the question in their words, and Answer — a pass from you,
 * tagged with their question. The same card as everything else waiting.
 * Renders nothing when nobody is asking. An ask does close, so it says when.
 */
export default function AsksForYou({ me }: { me: string }) {
  const { data, mutate } = useSWR(["asks-for-me", me], () => fetchAsksForMe(me), { revalidateOnFocus: false });
  const [answering, setAnswering] = useState<AskForMe | null>(null);
  const asks = (data ?? []).filter((a) => a.answered < 3).slice(0, 4);
  if (!asks.length) return null;

  return (
    <section aria-labelledby="asks-for-you" className="mt-8">
      <h3 id="asks-for-you" className="mb-3.5 scroll-mt-24 text-xl font-semibold text-ink-0">
        Your people are asking
      </h3>
      <ul className="grid gap-3 md:gap-4 lg:grid-cols-2">
        {asks.map((a) => (
          <WaitingCard
            key={a.id}
            person={a.by}
            date={`Until ${new Date(a.closesAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`}
            title="is asking for a film"
            actions={
              <button type="button" onClick={() => setAnswering(a)} className={darkPill}>
                {a.answered > 0 ? "Answer with another" : "Answer"}
              </button>
            }
          >
            <p className="font-display text-xl leading-tight text-ink-300">“{a.question}”</p>
            <p className="text-sm text-ink-500">
              Asked {dayOf(a.createdAt)}
              {a.answered > 0 && `. You answered${a.answered > 1 ? ` with ${a.answered}` : ""}`}.
            </p>
          </WaitingCard>
        ))}
      </ul>
      <AnswerSheet ask={answering} onClose={() => setAnswering(null)} onAnswered={() => void mutate()} />
    </section>
  );
}
