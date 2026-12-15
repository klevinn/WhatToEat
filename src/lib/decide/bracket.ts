export type DecisionOption = {
  id: string;
  name: string;
};

export type MatchStatus = "pending" | "complete" | "bye";

export type BracketMatch = {
  id: string;
  participantA: DecisionOption | null;
  participantB: DecisionOption | null;
  winner: DecisionOption | null;
  loser: DecisionOption | null;
  status: MatchStatus;
};

export type BracketRound = {
  title: string;
  matches: BracketMatch[];
};

export type ActiveMatch = {
  roundIndex: number;
  matchIndex: number;
  match: BracketMatch;
};

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));

    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function getRoundTitle(roundIndex: number, totalRounds: number): string {
  const roundsRemaining = totalRounds - roundIndex;

  if (roundsRemaining === 1) return "Final";
  if (roundsRemaining === 2) return "Semi-finals";
  if (roundsRemaining === 3) return "Quarter-finals";

  return `Round ${roundIndex + 1}`;
}

export function createBracket(
  options: DecisionOption[],
  random: () => number = Math.random,
): BracketRound[] {
  if (options.length < 2) return [];

  const shuffledOptions = shuffle(options, random);

  const bracketSize = 2 ** Math.ceil(Math.log2(shuffledOptions.length));

  const firstRoundMatchCount = bracketSize / 2;
  const byeCount = bracketSize - shuffledOptions.length;

  const byeOptions = shuffledOptions.slice(0, byeCount);
  const playingOptions = shuffledOptions.slice(byeCount);

  const firstRoundMatches: BracketMatch[] = [];

  for (let i = 0; i < playingOptions.length; i += 2) {
    firstRoundMatches.push({
      id: `r0m${firstRoundMatches.length}`,
      participantA: playingOptions[i],
      participantB: playingOptions[i + 1],
      winner: null,
      loser: null,
      status: "pending",
    });
  }

  byeOptions.forEach((option) => {
    firstRoundMatches.push({
      id: `r0m${firstRoundMatches.length}`,
      participantA: option,
      participantB: null,
      winner: option,
      loser: null,
      status: "bye",
    });
  });

  const shuffledMatches = shuffle(firstRoundMatches, random).map(
    (match, index) => {
      const reverse = random() < 0.5;

      return {
        ...match,
        id: `r0m${index}`,
        participantA: reverse ? match.participantB : match.participantA,
        participantB: reverse ? match.participantA : match.participantB,
      };
    },
  );

  const totalRounds = Math.log2(bracketSize);

  const rounds: BracketRound[] = [
    {
      title: getRoundTitle(0, totalRounds),
      matches: shuffledMatches,
    },
  ];

  let previousMatchCount = firstRoundMatchCount;

  for (let roundIndex = 1; roundIndex < totalRounds; roundIndex++) {
    const matchCount = previousMatchCount / 2;

    rounds.push({
      title: getRoundTitle(roundIndex, totalRounds),
      matches: Array.from({ length: matchCount }, (_, index) => ({
        id: `r${roundIndex}m${index}`,
        participantA: null,
        participantB: null,
        winner: null,
        loser: null,
        status: "pending" as const,
      })),
    });

    previousMatchCount = matchCount;
  }

  // Automatically advance first-round byes.
  if (rounds.length > 1) {
    rounds[0].matches.forEach((match, matchIndex) => {
      if (match.status !== "bye" || !match.winner) {
        return;
      }

      const nextMatchIndex = Math.floor(matchIndex / 2);

      const nextSlot = matchIndex % 2 === 0 ? "participantA" : "participantB";

      rounds[1].matches[nextMatchIndex][nextSlot] = match.winner;
    });
  }

  return rounds;
}

export function findNextMatch(rounds: BracketRound[]): ActiveMatch | null {
  for (let roundIndex = 0; roundIndex < rounds.length; roundIndex++) {
    for (
      let matchIndex = 0;
      matchIndex < rounds[roundIndex].matches.length;
      matchIndex++
    ) {
      const match = rounds[roundIndex].matches[matchIndex];

      if (
        match.status === "pending" &&
        match.participantA &&
        match.participantB
      ) {
        return {
          roundIndex,
          matchIndex,
          match,
        };
      }
    }
  }

  return null;
}

export function resolveMatch(
  currentRounds: BracketRound[],
  roundIndex: number,
  matchIndex: number,
  winner: DecisionOption,
): BracketRound[] {
  const currentRound = currentRounds[roundIndex];
  const currentMatch = currentRound?.matches[matchIndex];

  if (
    !currentMatch ||
    !currentMatch.participantA ||
    !currentMatch.participantB
  ) {
    return currentRounds;
  }

  const isParticipantA = currentMatch.participantA.id === winner.id;

  const isParticipantB = currentMatch.participantB.id === winner.id;

  if (!isParticipantA && !isParticipantB) {
    return currentRounds;
  }

  const rounds = currentRounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => ({ ...match })),
  }));

  const match = rounds[roundIndex].matches[matchIndex];

  const loser = isParticipantA ? match.participantB! : match.participantA!;

  match.winner = winner;
  match.loser = loser;
  match.status = "complete";

  if (roundIndex < rounds.length - 1) {
    const nextMatchIndex = Math.floor(matchIndex / 2);

    const nextSlot = matchIndex % 2 === 0 ? "participantA" : "participantB";

    rounds[roundIndex + 1].matches[nextMatchIndex][nextSlot] = winner;
  }

  return rounds;
}

export function getChampion(rounds: BracketRound[]): DecisionOption | null {
  if (rounds.length === 0) return null;

  const finalRound = rounds[rounds.length - 1];

  return finalRound.matches[0]?.winner ?? null;
}

export function getCompletedMatchCount(rounds: BracketRound[]): number {
  return rounds.reduce(
    (total, round) =>
      total +
      round.matches.filter((match) => match.status === "complete").length,
    0,
  );
}
