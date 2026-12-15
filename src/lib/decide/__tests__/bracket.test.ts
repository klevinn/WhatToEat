import { describe, it, expect } from "vitest";

import {
  createBracket,
  findNextMatch,
  resolveMatch,
  getChampion,
  getCompletedMatchCount,
} from "../bracket";

import type { DecisionOption } from "../bracket";

function createOptions(count: number): DecisionOption[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `option-${index + 1}`,
    name: `Option ${index + 1}`,
  }));
}

// Keeps the shuffle deterministic so tests are repeatable.
const predictableRandom = () => 0.999999;

describe("createBracket", () => {
  it("returns an empty bracket with fewer than two options", () => {
    expect(createBracket([])).toEqual([]);
    expect(createBracket(createOptions(1))).toEqual([]);
  });

  it("creates a single match for two options", () => {
    const rounds = createBracket(createOptions(2), predictableRandom);

    expect(rounds).toHaveLength(1);
    expect(rounds[0].matches).toHaveLength(1);
    expect(rounds[0].matches[0].status).toBe("pending");
  });

  it("automatically advances byes with three options", () => {
    const rounds = createBracket(createOptions(3), predictableRandom);

    expect(rounds).toHaveLength(2);
    expect(rounds[0].matches).toHaveLength(2);

    const byeMatches = rounds[0].matches.filter(
      (match) => match.status === "bye",
    );

    expect(byeMatches).toHaveLength(1);
    expect(byeMatches[0].winner).not.toBeNull();

    // The bye winner should already occupy a slot in the final.
    expect(rounds[1].matches[0].participantB).toEqual(byeMatches[0].winner);
  });

  it("creates the correct bracket structure for five options", () => {
    const rounds = createBracket(createOptions(5), predictableRandom);

    expect(rounds).toHaveLength(3);
    expect(rounds.map((round) => round.matches.length)).toEqual([4, 2, 1]);

    const byeMatches = rounds[0].matches.filter(
      (match) => match.status === "bye",
    );

    expect(byeMatches).toHaveLength(3);
  });

  it("creates a bracket without byes for eight options", () => {
    const rounds = createBracket(createOptions(8), predictableRandom);

    expect(rounds).toHaveLength(3);
    expect(rounds[0].matches).toHaveLength(4);

    expect(rounds[0].matches.every((match) => match.status === "pending")).toBe(
      true,
    );
  });
});

describe("findNextMatch", () => {
  it("finds the first playable match", () => {
    const rounds = createBracket(createOptions(3), predictableRandom);

    const nextMatch = findNextMatch(rounds);

    expect(nextMatch).not.toBeNull();
    expect(nextMatch?.roundIndex).toBe(0);
    expect(nextMatch?.match.status).toBe("pending");
    expect(nextMatch?.match.participantA).not.toBeNull();
    expect(nextMatch?.match.participantB).not.toBeNull();
  });

  it("returns null when no playable matches remain", () => {
    expect(findNextMatch([])).toBeNull();

    const rounds = createBracket(createOptions(3), predictableRandom);

    rounds[0].matches[0].status = "complete";

    expect(findNextMatch(rounds)).toBeNull();
  });
});

describe("resolveMatch", () => {
  it("records the winner and loser and advances the winner", () => {
    const originalRounds = createBracket(createOptions(3), predictableRandom);

    const nextMatch = findNextMatch(originalRounds);

    expect(nextMatch).not.toBeNull();

    const participantA = nextMatch!.match.participantA!;
    const participantB = nextMatch!.match.participantB!;

    const updatedRounds = resolveMatch(
      originalRounds,
      nextMatch!.roundIndex,
      nextMatch!.matchIndex,
      participantA,
    );

    const resolvedMatch =
      updatedRounds[nextMatch!.roundIndex].matches[nextMatch!.matchIndex];

    expect(resolvedMatch.status).toBe("complete");
    expect(resolvedMatch.winner).toEqual(participantA);
    expect(resolvedMatch.loser).toEqual(participantB);

    // The original bracket should remain unchanged.
    expect(
      originalRounds[nextMatch!.roundIndex].matches[nextMatch!.matchIndex]
        .status,
    ).toBe("pending");

    // The winner should advance to the final.
    expect(findNextMatch(updatedRounds)?.roundIndex).toBe(1);
  });

  it("rejects a winner who is not part of the matchup", () => {
    const rounds = createBracket(createOptions(3), predictableRandom);
    const unrelatedOption = createOptions(1)[0];

    const result = resolveMatch(rounds, 0, 0, unrelatedOption);

    expect(result).toBe(rounds);
  });

  it("returns the original bracket for an invalid match index", () => {
    const rounds = createBracket(createOptions(3), predictableRandom);

    const result = resolveMatch(
      rounds,
      0,
      999,
      rounds[0].matches[0].participantA!,
    );

    expect(result).toBe(rounds);
  });
});

describe("getChampion", () => {
  it("returns null when the bracket is empty", () => {
    expect(getChampion([])).toBeNull();
  });

  it("returns the final winner", () => {
    const rounds = createBracket(createOptions(2), predictableRandom);
    const winner = rounds[0].matches[0].participantA!;

    const completedRounds = resolveMatch(rounds, 0, 0, winner);

    expect(getChampion(completedRounds)).toEqual(winner);
  });
});

describe("getCompletedMatchCount", () => {
  it("counts completed matches but excludes byes", () => {
    const rounds = createBracket(createOptions(3), predictableRandom);

    expect(getCompletedMatchCount(rounds)).toBe(0);

    const nextMatch = findNextMatch(rounds)!;

    const updatedRounds = resolveMatch(
      rounds,
      nextMatch.roundIndex,
      nextMatch.matchIndex,
      nextMatch.match.participantA!,
    );

    expect(getCompletedMatchCount(updatedRounds)).toBe(1);
  });
});
