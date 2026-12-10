
"use client";

import {
    FormEvent,
    useEffect,
    useRef,
    useState,
} from "react";
import styles from "./decide.module.css";

type DecisionMethod = "quick-pick" | "guided";
type BracketMode = "manual" | "random";
type PageStage = "setup" | "bracket" | "result";

type DecisionOption = {
    id: string;
    name: string;
};

const DECIDE_IMPORT_STORAGE_KEY = "whattheate:decide-import:v1";

type DecideImportPayload = {
    version: 1;
    options: DecisionOption[];
};

type MatchStatus = "pending" | "complete" | "bye";

type BracketMatch = {
    id: string;
    participantA: DecisionOption | null;
    participantB: DecisionOption | null;
    winner: DecisionOption | null;
    loser: DecisionOption | null;
    status: MatchStatus;
};

type BracketRound = {
    title: string;
    matches: BracketMatch[];
};

type ActiveMatch = {
    roundIndex: number;
    matchIndex: number;
    match: BracketMatch;
};

function shuffle<T>(items: T[]): T[] {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

function getRoundTitle(
    roundIndex: number,
    totalRounds: number
): string {
    const roundsRemaining = totalRounds - roundIndex;

    if (roundsRemaining === 1) return "Final";
    if (roundsRemaining === 2) return "Semi-finals";
    if (roundsRemaining === 3) return "Quarter-finals";

    return `Round ${roundIndex + 1}`;
}

function createBracket(
    options: DecisionOption[]
): BracketRound[] {
    const shuffledOptions = shuffle(options);

    const bracketSize = 2 ** Math.ceil(
        Math.log2(shuffledOptions.length)
    );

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

    const shuffledMatches = shuffle(firstRoundMatches).map(
        (match, index) => {
            const reverse = Math.random() < 0.5;

            return {
                ...match,
                id: `r0m${index}`,
                participantA: reverse
                    ? match.participantB
                    : match.participantA,
                participantB: reverse
                    ? match.participantA
                    : match.participantB,
            };
        }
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
                status: "pending",
            })),
        });

        previousMatchCount = matchCount;
    }

    // Automatically advance first-round byes.
    if (rounds.length > 1) {
        rounds[0].matches.forEach((match, matchIndex) => {
            if (match.status !== "bye" || !match.winner) return;

            const nextMatchIndex = Math.floor(matchIndex / 2);
            const nextSlot =
                matchIndex % 2 === 0
                    ? "participantA"
                    : "participantB";

            rounds[1].matches[nextMatchIndex][nextSlot] = match.winner;
        });
    }

    return rounds;
}

function findNextMatch(
    rounds: BracketRound[]
): ActiveMatch | null {
    for (
        let roundIndex = 0;
        roundIndex < rounds.length;
        roundIndex++
    ) {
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

function resolveMatch(
    currentRounds: BracketRound[],
    roundIndex: number,
    matchIndex: number,
    winner: DecisionOption
): BracketRound[] {
    const rounds = currentRounds.map((round) => ({
        ...round,
        matches: round.matches.map((match) => ({ ...match })),
    }));

    const match = rounds[roundIndex].matches[matchIndex];

    if (!match.participantA || !match.participantB) {
        return currentRounds;
    }

    const loser =
        match.participantA.id === winner.id
            ? match.participantB
            : match.participantA;

    match.winner = winner;
    match.loser = loser;
    match.status = "complete";

    if (roundIndex < rounds.length - 1) {
        const nextMatchIndex = Math.floor(matchIndex / 2);

        const nextSlot =
            matchIndex % 2 === 0
                ? "participantA"
                : "participantB";

        rounds[roundIndex + 1].matches[nextMatchIndex][nextSlot] =
            winner;
    }

    return rounds;
}

function getChampion(
    rounds: BracketRound[]
): DecisionOption | null {
    if (rounds.length === 0) return null;

    const finalRound = rounds[rounds.length - 1];

    return finalRound.matches[0]?.winner ?? null;
}

function getCompletedMatchCount(
    rounds: BracketRound[]
): number {
    return rounds.reduce(
        (total, round) =>
            total +
            round.matches.filter(
                (match) => match.status === "complete"
            ).length,
        0
    );
}

function wait(milliseconds: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

function AnimatedLetters({
    text,
    className = "",
    stagger = 45,
    startDelay = 0,
}: {
    text: string;
    className?: string;
    stagger?: number;
    startDelay?: number;
}) {
    return (
        <span className={className} aria-label={text}>
            {Array.from(text).map((character, index) => (
                <span
                    key={`${character}-${index}`}
                    className={styles.letter}
                    aria-hidden="true"
                    style={{
                        animationDelay: `${startDelay + index * stagger}ms`,
                    }}
                >
                    {character === " " ? "\u00A0" : character}
                </span>
            ))}
        </span>
    );
}

export default function DecidePage() {
    const [options, setOptions] = useState<DecisionOption[]>([]);
    const [inputValue, setInputValue] = useState("");

    // Import a shortlist passed from Discover.
    useEffect(() => {
        try {
            const stored = window.sessionStorage.getItem(
                DECIDE_IMPORT_STORAGE_KEY
            );

            if (!stored) return;

            const parsed: unknown = JSON.parse(stored);

            if (
                typeof parsed !== "object" ||
                parsed === null ||
                !("version" in parsed) ||
                parsed.version !== 1 ||
                !("options" in parsed) ||
                !Array.isArray(parsed.options)
            ) {
                return;
            }

            const importedOptions: DecisionOption[] = [];
            const seenNames = new Set<string>();

            for (const item of parsed.options) {
                if (
                    typeof item !== "object" ||
                    item === null ||
                    !("name" in item) ||
                    typeof item.name !== "string"
                ) {
                    continue;
                }

                const name = item.name.trim().slice(0, 80);
                const normalizedName = name.toLowerCase();

                if (!name || seenNames.has(normalizedName)) {
                    continue;
                }

                seenNames.add(normalizedName);

                importedOptions.push({
                    id:
                        "id" in item && typeof item.id === "string"
                            ? item.id
                            : crypto.randomUUID(),
                    name,
                });
            }

            setOptions(importedOptions);
        } catch {
            // Decide remains usable even if the import cannot be read.
        } finally {
            window.sessionStorage.removeItem(
                DECIDE_IMPORT_STORAGE_KEY
            );
        }
    }, []);

    const [method, setMethod] =
        useState<DecisionMethod>("quick-pick");

    const [bracketMode, setBracketMode] =
        useState<BracketMode>("manual");

    const [stage, setStage] = useState<PageStage>("setup");

    const [rounds, setRounds] = useState<BracketRound[]>([]);
    const [history, setHistory] = useState<BracketRound[][]>([]);

    const [quickPickWinner, setQuickPickWinner] =
        useState<DecisionOption | null>(null);

    const [isResolving, setIsResolving] = useState(false);
    const [isSkipping, setIsSkipping] = useState(false);

    const [currentRandomMatchId, setCurrentRandomMatchId] =
        useState<string | null>(null);

    const skipRef = useRef(false);
    const runIdRef = useRef(0);

    const canContinue =
        method === "quick-pick"
            ? options.length >= 1
            : options.length >= 2;

    const activeMatch = findNextMatch(rounds);

    const completedMatches = getCompletedMatchCount(rounds);
    const totalMatches = Math.max(0, options.length - 1);

    const champion = getChampion(rounds);

    const progress =
        totalMatches > 0
            ? Math.round((completedMatches / totalMatches) * 100)
            : 0;

    function addOption(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const trimmedOption = inputValue.trim();

        if (!trimmedOption) return;

        const alreadyExists = options.some(
            (option) =>
                option.name.toLowerCase() === trimmedOption.toLowerCase()
        );

        if (alreadyExists) return;

        const newOption: DecisionOption = {
            id: crypto.randomUUID(),
            name: trimmedOption,
        };

        setOptions((current) => [...current, newOption]);
        setInputValue("");
    }

    function removeOption(id: string) {
        setOptions((current) =>
            current.filter((option) => option.id !== id)
        );
    }

    function selectMethod(nextMethod: DecisionMethod) {
        setMethod(nextMethod);
    }

    function selectBracketMode(nextMode: BracketMode) {
        setBracketMode(nextMode);
    }

    function exitBracket() {
        // Invalidate the current random run and stop its animation.
        runIdRef.current += 1;
        skipRef.current = true;

        setIsResolving(false);
        setIsSkipping(false);
        setCurrentRandomMatchId(null);

        // Preserve options so the user can edit their list.
        setRounds([]);
        setHistory([]);
        setQuickPickWinner(null);
        setStage("setup");
    }

    function startQuickPick() {
        const randomIndex = Math.floor(Math.random() * options.length);

        setQuickPickWinner(options[randomIndex]);
        setStage("result");
    }

    async function runRandomBracket(
        initialRounds: BracketRound[]
    ) {
        const currentRunId = ++runIdRef.current;

        skipRef.current = false;
        setIsSkipping(false);
        setIsResolving(true);

        let workingRounds = initialRounds;

        while (true) {
            if (currentRunId !== runIdRef.current) return;

            const nextMatch = findNextMatch(workingRounds);

            if (!nextMatch) break;

            setCurrentRandomMatchId(nextMatch.match.id);

            // Give the user time to see the active matchup.
            if (!skipRef.current) {
                await wait(900);
            }

            if (currentRunId !== runIdRef.current) return;

            const participantA = nextMatch.match.participantA!;
            const participantB = nextMatch.match.participantB!;

            const winner =
                Math.random() < 0.5
                    ? participantA
                    : participantB;

            workingRounds = resolveMatch(
                workingRounds,
                nextMatch.roundIndex,
                nextMatch.matchIndex,
                winner
            );

            setRounds(workingRounds);

            // Hold the winner highlight before moving on.
            if (!skipRef.current) {
                await wait(1100);
            }
        }

        if (currentRunId !== runIdRef.current) return;

        setRounds(workingRounds);
        setCurrentRandomMatchId(null);
        setIsResolving(false);
        setIsSkipping(false);
        setStage("result");
    }

    function handleContinue() {
        if (!canContinue) return;

        if (method === "quick-pick") {
            startQuickPick();
            return;
        }

        const initialRounds = createBracket(options);

        setRounds(initialRounds);
        setHistory([]);
        setStage("bracket");

        if (bracketMode === "random") {
            void runRandomBracket(initialRounds);
        }
    }

    function chooseWinner(winner: DecisionOption) {
        if (isResolving || !activeMatch) return;

        setHistory((current) => [...current, rounds]);

        const nextRounds = resolveMatch(
            rounds,
            activeMatch.roundIndex,
            activeMatch.matchIndex,
            winner
        );

        setRounds(nextRounds);

        if (!findNextMatch(nextRounds)) {
            setStage("result");
        }
    }

    function undoLastDecision() {
        if (isResolving || history.length === 0) return;

        const previousRounds = history[history.length - 1];

        setRounds(previousRounds);
        setHistory((current) => current.slice(0, -1));
        setStage("bracket");
    }

    function skipRandomAnimation() {
        if (!isResolving) return;

        skipRef.current = true;
        setIsSkipping(true);
    }

    function restartBracket() {
        if (bracketMode === "random") {
            const newRounds = createBracket(options);

            setRounds(newRounds);
            setHistory([]);
            setStage("bracket");

            void runRandomBracket(newRounds);
            return;
        }

        const newRounds = createBracket(options);

        setRounds(newRounds);
        setHistory([]);
        setStage("bracket");
    }

    function renderBracketOverview() {
        if (rounds.length === 0) return null;

        const isRandom = bracketMode === "random";

        return (
            <section
                className={`${styles.bracketOverview} ${isRandom ? styles.randomBracketOverview : ""
                    }`}
            >
                <div className={styles.overviewHeading}>
                    <h2 className={styles.overviewTitle}>
                        Tournament bracket
                    </h2>

                    <span className={styles.overviewHint}>
                        {completedMatches} / {totalMatches} matchups completed
                    </span>
                </div>

                <div className={styles.bracketRounds}>
                    {rounds.map((round) => (
                        <div className={styles.bracketRound} key={round.title}>
                            <h3 className={styles.bracketRoundTitle}>
                                {round.title}
                            </h3>

                            {round.matches.map((match) => {
                                const isCurrent =
                                    activeMatch?.match.id === match.id ||
                                    currentRandomMatchId === match.id;

                                return (
                                    <div
                                        className={styles.bracketPair}
                                        key={match.id}
                                    >
                                        {[match.participantA, match.participantB].map(
                                            (participant, slotIndex) => {
                                                const isWinner =
                                                    participant !== null &&
                                                    match.winner?.id === participant.id;

                                                const isEliminated =
                                                    participant !== null &&
                                                    match.loser?.id === participant.id;

                                                const isPending = participant === null;

                                                return (
                                                    <div
                                                        className={styles.bracketEntry}
                                                        key={`${match.id}-${slotIndex}`}
                                                        data-winner={isWinner}
                                                        data-eliminated={isEliminated}
                                                        data-current={isCurrent}
                                                        data-pending={isPending}
                                                    >
                                                        {participant?.name ?? "Awaiting winner"}
                                                        {match.status === "bye" &&
                                                            slotIndex === 1
                                                            ? " — BYE"
                                                            : ""}
                                                    </div>
                                                );
                                            }
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </section>
        );
    }

    function renderProgress() {
        return (
            <div className={styles.progressSection}>
                <div className={styles.progressTop}>
                    <span>
                        {completedMatches} of {totalMatches} matchups completed
                    </span>

                    <span>{progress}%</span>
                </div>

                <div
                    className={styles.progressTrack}
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                >
                    <div
                        className={styles.progressFill}
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </div>
        );
    }

    function renderMatchup() {
        if (!activeMatch) return null;

        const { match } = activeMatch;

        const isRandom = bracketMode === "random";
        const isCurrentRandomMatch =
            currentRandomMatchId === match.id;

        return (
            <section
                className={`${styles.matchupSection} ${isRandom ? styles.randomMatchupSection : ""
                    }`}
            >
                <h2 className={styles.matchupHeading}>
                    {isResolving
                        ? "Let's see what fate decides."
                        : "Which one stays?"}
                </h2>

                <div className={styles.matchupCards}>
                    <button
                        className={`${styles.matchupCard} ${isCurrentRandomMatch ? styles.randomWinner : ""
                            }`}
                        type="button"
                        disabled={isRandom || isResolving}
                        onClick={() => chooseWinner(match.participantA!)}
                    >
                        <span className={styles.matchupCardLabel}>
                            Option A
                        </span>

                        <h3 className={styles.matchupOptionName}>
                            {match.participantA?.name}
                        </h3>

                        <span className={styles.matchupCardHint}>
                            {isRandom
                                ? "Awaiting random selection"
                                : "Select to advance"}
                        </span>
                    </button>

                    <span className={styles.versus}>vs</span>

                    <button
                        className={`${styles.matchupCard} ${isCurrentRandomMatch ? styles.randomWinner : ""
                            }`}
                        type="button"
                        disabled={isRandom || isResolving}
                        onClick={() => chooseWinner(match.participantB!)}
                    >
                        <span className={styles.matchupCardLabel}>
                            Option B
                        </span>

                        <h3 className={styles.matchupOptionName}>
                            {match.participantB?.name}
                        </h3>

                        <span className={styles.matchupCardHint}>
                            {isRandom
                                ? "Awaiting random selection"
                                : "Select to advance"}
                        </span>
                    </button>
                </div>

                {isRandom && isResolving && (
                    <p
                        className={styles.randomStatus}
                        data-active="true"
                    >
                        {isSkipping
                            ? "Finishing the remaining matchups..."
                            : "Randomly deciding the winner..."}
                    </p>
                )}

                <div className={styles.matchupControls}>
                    <button
                        className={styles.undoButton}
                        type="button"
                        disabled={history.length === 0 || isResolving}
                        onClick={undoLastDecision}
                    >
                        ← Undo
                    </button>

                    <span className={styles.controlHint}>
                        {isRandom
                            ? "The bracket resolves automatically."
                            : "Choose the option you'd prefer to keep."}
                    </span>

                    {isRandom ? (
                        <button
                            className={styles.secondaryButton}
                            type="button"
                            disabled={!isResolving}
                            onClick={skipRandomAnimation}
                        >
                            Skip animation
                        </button>
                    ) : (
                        <span />
                    )}
                </div>
            </section>
        );
    }

    function renderResult() {
        const winner =
            method === "quick-pick"
                ? quickPickWinner
                : champion;

        if (!winner) return null;

        return (
            <section className={styles.resultSection}>
                <p className={styles.resultEyebrow}>
                    {method === "quick-pick"
                        ? "QUICK PICK"
                        : "THE DECISION IS MADE"}
                </p>

                <h2 className={styles.resultHeading}>
                    You&apos;re going with...
                </h2>

                <p className={styles.resultWinner}>
                    {winner.name}
                </p>

                <p className={styles.resultDescription}>
                    {method === "quick-pick"
                        ? "Randomly selected from your list. No overthinking necessary."
                        : "The bracket has spoken. It's time to settle on this choice."}
                </p>

                <div className={styles.resultActions}>
                    {method === "guided" && bracketMode === "manual" && (
                        <button
                            className={styles.secondaryButton}
                            type="button"
                            disabled={history.length === 0}
                            onClick={undoLastDecision}
                        >
                            ← Undo last decision
                        </button>
                    )}

                    {method === "guided" && bracketMode === "random" && (
                        <button
                            className={styles.secondaryButton}
                            type="button"
                            onClick={restartBracket}
                        >
                            Replay bracket
                        </button>
                    )}

                    {method === "quick-pick" && (
                        <button
                            className={styles.secondaryButton}
                            type="button"
                            onClick={startQuickPick}
                        >
                            Pick again
                        </button>
                    )}

                    <button
                        className={styles.primaryButton}
                        type="button"
                        onClick={exitBracket}
                    >
                        Start over
                    </button>
                </div>
            </section>
        );
    }

    return (
        <main className={styles.page}>
            <div className={styles.container}>
                {stage === "setup" && (
                    <>
                        <header className={styles.intro}>
                            <p className={styles.eyebrow}>
                                WHATTOEAT / DECIDE
                            </p>

                            <h1 className={styles.heading}>
                                <AnimatedLetters text="Let's settle" />
                                <br />
                                <AnimatedLetters text="this." startDelay={450} />
                            </h1>

                            <p className={styles.description}>
                                Too many options, not enough decisions.
                                Bring your list and let&apos;s figure out where to eat.
                            </p>
                        </header>

                        <div className={styles.content}>
                            <section className={styles.section}>
                                <div className={styles.sectionHeading}>
                                    <h2 className={styles.sectionTitle}>
                                        Your options
                                    </h2>

                                    <span className={styles.sectionHint}>
                                        {options.length} added
                                    </span>
                                </div>

                                <form
                                    className={styles.optionForm}
                                    onSubmit={addOption}
                                >
                                    <input
                                        className={styles.optionInput}
                                        type="text"
                                        placeholder="Add somewhere to eat..."
                                        value={inputValue}
                                        onChange={(event) =>
                                            setInputValue(event.target.value)
                                        }
                                        aria-label="Enter an option"
                                        maxLength={80}
                                    />

                                    <button
                                        className={styles.addButton}
                                        type="submit"
                                        disabled={!inputValue.trim()}
                                    >
                                        Add +
                                    </button>
                                </form>

                                {options.length > 0 ? (
                                    <div className={styles.optionList}>
                                        {options.map((option) => (
                                            <div
                                                className={styles.optionItem}
                                                key={option.id}
                                            >
                                                <span className={styles.optionName}>
                                                    {option.name}
                                                </span>

                                                <button
                                                    className={styles.removeButton}
                                                    type="button"
                                                    onClick={() => removeOption(option.id)}
                                                    aria-label={`Remove ${option.name}`}
                                                    title={`Remove ${option.name}`}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className={styles.emptyOptions}>
                                        Your list is empty. Add a few options to get started.
                                    </div>
                                )}

                                <p className={styles.optionCount}>
                                    {options.length === 0
                                        ? "Start by adding your first option."
                                        : options.length === 1
                                            ? "One option added. Add another if you want to run a bracket."
                                            : `${options.length} options ready to go.`}
                                </p>
                            </section>

                            <section className={styles.section}>
                                <div className={styles.sectionHeading}>
                                    <h2 className={styles.sectionTitle}>
                                        How should we decide?
                                    </h2>
                                </div>

                                <div className={styles.methods}>
                                    <button
                                        className={styles.methodCard}
                                        type="button"
                                        data-selected={method === "quick-pick"}
                                        onClick={() => selectMethod("quick-pick")}
                                        aria-pressed={method === "quick-pick"}
                                    >
                                        <div className={styles.methodTop}>
                                            <h3 className={styles.methodName}>
                                                Quick Pick
                                            </h3>

                                            <span className={styles.methodIndicator}>
                                                {method === "quick-pick" ? "✓" : ""}
                                            </span>
                                        </div>

                                        <p className={styles.methodDescription}>
                                            No questions, no hesitation. Give us your list
                                            and we&apos;ll randomly pick one.
                                        </p>
                                    </button>

                                    <div>
                                        <button
                                            className={styles.methodCard}
                                            type="button"
                                            data-selected={method === "guided"}
                                            onClick={() => selectMethod("guided")}
                                            aria-pressed={method === "guided"}
                                        >
                                            <div className={styles.methodTop}>
                                                <h3 className={styles.methodName}>
                                                    Guided Decision
                                                </h3>

                                                <span className={styles.methodIndicator}>
                                                    {method === "guided" ? "✓" : ""}
                                                </span>
                                            </div>

                                            <p className={styles.methodDescription}>
                                                Narrow down your options through an elimination
                                                bracket. You decide, or leave it to chance.
                                            </p>
                                        </button>

                                        {method === "guided" && (
                                            <div className={styles.bracketModes}>
                                                <button
                                                    className={styles.bracketMode}
                                                    type="button"
                                                    data-selected={bracketMode === "manual"}
                                                    onClick={() => selectBracketMode("manual")}
                                                    aria-pressed={bracketMode === "manual"}
                                                >
                                                    Manual
                                                </button>

                                                <button
                                                    className={styles.bracketMode}
                                                    type="button"
                                                    data-selected={bracketMode === "random"}
                                                    onClick={() => selectBracketMode("random")}
                                                    aria-pressed={bracketMode === "random"}
                                                >
                                                    Random
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <button
                                    className={styles.continueButton}
                                    type="button"
                                    disabled={!canContinue}
                                    onClick={handleContinue}
                                >
                                    Let&apos;s go
                                </button>

                                <p className={styles.helperText}>
                                    {!canContinue
                                        ? method === "quick-pick"
                                            ? "Add at least one option to continue."
                                            : "Add at least two options to start a bracket."
                                        : "You can change your options and method before continuing."}
                                </p>
                            </section>
                        </div>
                    </>
                )}

                {stage === "bracket" && (
                    <>
                        <header className={styles.bracketHeader}>
                            <div className={styles.bracketIntro}>
                                <p className={styles.eyebrow}>
                                    WHATTOEAT / DECIDE
                                </p>

                                <h1 className={styles.bracketTitle}>
                                    <AnimatedLetters text="Let's narrow it down." />
                                </h1>

                                <p className={styles.bracketSubtitle}>
                                    {bracketMode === "manual"
                                        ? "Choose which option you'd prefer to keep. One winner will remain."
                                        : "Sit back and let chance decide where you're going."}
                                </p>
                            </div>

                            <div className={styles.bracketHeaderActions}>
                                <span className={styles.bracketRoundLabel}>
                                    {activeMatch
                                        ? rounds[activeMatch.roundIndex].title
                                        : "Almost there"}
                                </span>

                                <button
                                    className={styles.exitButton}
                                    type="button"
                                    onClick={exitBracket}
                                >
                                    ← Exit
                                </button>
                            </div>
                        </header>

                        {renderProgress()}
                        {renderMatchup()}
                        {renderBracketOverview()}
                    </>
                )}

                {stage === "result" && renderResult()}
            </div>
        </main>
    );
}
