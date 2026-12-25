
"use client";

import {
    FormEvent,
    startTransition,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    createBracket,
    findNextMatch,
    resolveMatch,
    getChampion,
    getCompletedMatchCount,
} from "@/lib/decide/bracket";

import type {
    DecisionOption,
    BracketRound,
} from "@/lib/decide/bracket";

import styles from "./decide.module.css";

type DecisionMethod = "quick-pick" | "guided";
type BracketMode = "manual" | "random";
type PageStage = "setup" | "bracket" | "result";

const DECIDE_IMPORT_STORAGE_KEY = "whattheate:decide-import:v1";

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

            startTransition(() => {
                setOptions(importedOptions);
            });
        } catch {
            // Decide remains usable even if the import cannot be read.
        } finally {
            try {
                window.sessionStorage.removeItem(
                    DECIDE_IMPORT_STORAGE_KEY
                );
            } catch {
                // Storage access can be blocked; imported page state remains usable.
            }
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
                    <div>
                        <p className={styles.eyebrow}>
                            THE BIG PICTURE
                        </p>

                        <h2 className={styles.overviewTitle}>
                            Your bracket
                        </h2>
                    </div>

                    <span className={styles.overviewCount}>
                        {completedMatches} / {totalMatches} decisions
                    </span>
                </div>

                <div className={styles.roundsOverview}>
                    {rounds.map((round, roundIndex) => (
                        <div
                            className={styles.overviewRound}
                            key={roundIndex}
                        >
                            <h3 className={styles.overviewRoundTitle}>
                                {round.title}
                            </h3>

                            <div className={styles.overviewMatches}>
                                {round.matches.map((match) => (
                                    <div
                                        className={styles.overviewMatch}
                                        key={match.id}
                                    >
                                        <div
                                            className={`${styles.overviewParticipant} ${match.winner?.id === match.participantA?.id
                                                ? styles.overviewWinner
                                                : ""
                                                }`}
                                        >
                                            <span>
                                                {match.participantA?.name ?? "TBD"}
                                            </span>

                                            {match.winner?.id === match.participantA?.id && (
                                                <span className={styles.winnerIndicator}>
                                                    ✓
                                                </span>
                                            )}
                                        </div>

                                        <div
                                            className={`${styles.overviewParticipant} ${match.winner?.id === match.participantB?.id
                                                ? styles.overviewWinner
                                                : ""
                                                }`}
                                        >
                                            <span>
                                                {match.participantB?.name ?? "TBD"}
                                            </span>

                                            {match.winner?.id === match.participantB?.id && (
                                                <span className={styles.winnerIndicator}>
                                                    ✓
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </section>
        );
    }

    function renderProgress() {
        return (
            <section className={styles.progressSection}>
                <div className={styles.progressHeading}>
                    <span className={styles.progressLabel}>
                        BRACKET PROGRESS
                    </span>

                    <span className={styles.progressValue}>
                        {progress}%
                    </span>
                </div>

                <div className={styles.progressTrack}>
                    <div
                        className={styles.progressFill}
                        style={{ width: `${progress}%` }}
                    />
                </div>

                <div className={styles.progressDetails}>
                    <span>
                        {completedMatches} of {totalMatches} decisions made
                    </span>

                    {isResolving && (
                        <span className={styles.progressStatus}>
                            {isSkipping ? "Finishing up..." : "Deciding..."}
                        </span>
                    )}
                </div>
            </section>
        );
    }

    function renderMatchup() {
        if (!activeMatch) return null;

        const { match } = activeMatch;

        const isRandom = bracketMode === "random";

        return (
            <section className={styles.matchupSection}>
                <div className={styles.matchupHeading}>
                    <p className={styles.eyebrow}>
                        {isRandom ? "LET CHANCE DECIDE" : "MAKE YOUR CHOICE"}
                    </p>

                    <h2 className={styles.matchupTitle}>
                        Which would you rather have?
                    </h2>
                </div>

                <div
                    className={`${styles.matchupCards} ${isRandom ? styles.randomMatchupCards : ""
                        }`}
                >
                    <button
                        className={`${styles.matchupCard} ${currentRandomMatchId === match.id && isRandom
                            ? styles.activeRandomMatch
                            : ""
                            }`}
                        type="button"
                        disabled={isResolving}
                        onClick={() => {
                            if (match.participantA) {
                                chooseWinner(match.participantA);
                            }
                        }}
                    >
                        <span className={styles.matchupOptionLabel}>
                            OPTION A
                        </span>

                        <span className={styles.matchupOptionName}>
                            {match.participantA?.name}
                        </span>

                        <span className={styles.matchupChoose}>
                            {isRandom ? " " : "Choose this"}
                        </span>
                    </button>

                    <span className={styles.matchupVersus}>
                        OR
                    </span>

                    <button
                        className={`${styles.matchupCard} ${currentRandomMatchId === match.id && isRandom
                            ? styles.activeRandomMatch
                            : ""
                            }`}
                        type="button"
                        disabled={isResolving}
                        onClick={() => {
                            if (match.participantB) {
                                chooseWinner(match.participantB);
                            }
                        }}
                    >
                        <span className={styles.matchupOptionLabel}>
                            OPTION B
                        </span>

                        <span className={styles.matchupOptionName}>
                            {match.participantB?.name}
                        </span>

                        <span className={styles.matchupChoose}>
                            {isRandom ? " " : "Choose this"}
                        </span>
                    </button>
                </div>

                {isResolving && (
                    <div className={styles.randomStatus}>
                        <p>
                            {isSkipping
                                ? "Finishing the remaining matches..."
                                : "Letting chance decide..."}
                        </p>

                        <button
                            className={styles.skipButton}
                            type="button"
                            onClick={skipRandomAnimation}
                        >
                            Skip animation
                        </button>
                    </div>
                )}

                {!isResolving && history.length > 0 && (
                    <button
                        className={styles.undoButton}
                        type="button"
                        onClick={undoLastDecision}
                    >
                        ← Undo previous decision
                    </button>
                )}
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
                <div className={styles.resultContent}>
                    <p className={styles.eyebrow}>
                        WHATTOEAT / THE DECISION IS MADE
                    </p>

                    <h1 className={styles.resultTitle}>
                        <AnimatedLetters text="It's settled." />
                    </h1>

                    <p className={styles.resultSubtitle}>
                        Your next meal is...
                    </p>

                    <div className={styles.winnerCard}>
                        <span className={styles.winnerLabel}>
                            THE WINNER
                        </span>

                        <h2 className={styles.winnerName}>
                            {winner.name}
                        </h2>
                    </div>

                    <div className={styles.resultActions}>
                        <button
                            className={styles.primaryButton}
                            type="button"
                            onClick={exitBracket}
                        >
                            Back to options
                        </button>

                        {method === "guided" && (
                            <button
                                className={styles.secondaryButton}
                                type="button"
                                onClick={restartBracket}
                            >
                                Try again
                            </button>
                        )}
                    </div>
                </div>
            </section>
        );
    }

    return (
        <main className={styles.page}>
            <div className={styles.container}>
                {stage === "setup" && (
                    <>
                        <header className={styles.pageHeader}>
                            <p className={styles.eyebrow}>
                                WHATTOEAT / DECIDE
                            </p>

                            <h1 className={styles.pageTitle}>
                                <AnimatedLetters text="Let's figure out" />
                                <br />
                                <AnimatedLetters text="what to eat." />
                            </h1>

                            <p className={styles.pageSubtitle}>
                                Add your options, then let us help you make
                                the call.
                            </p>
                        </header>

                        <div className={styles.setupLayout}>
                            <section className={styles.section}>
                                <div className={styles.sectionHeading}>
                                    <div>
                                        <p className={styles.eyebrow}>
                                            YOUR OPTIONS
                                        </p>

                                        <h2 className={styles.sectionTitle}>
                                            What are you considering?
                                        </h2>
                                    </div>

                                    <span className={styles.optionCountBadge}>
                                        {options.length}
                                    </span>
                                </div>

                                <form
                                    className={styles.addOptionForm}
                                    onSubmit={addOption}
                                >
                                    <input
                                        className={styles.optionInput}
                                        type="text"
                                        value={inputValue}
                                        onChange={(event) =>
                                            setInputValue(event.target.value)
                                        }
                                        placeholder="e.g. Chicken rice"
                                        maxLength={80}
                                    />

                                    <button
                                        className={styles.addButton}
                                        type="submit"
                                        disabled={!inputValue.trim()}
                                    >
                                        Add option
                                    </button>
                                </form>

                                {options.length > 0 ? (
                                    <div className={styles.optionsList}>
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
                                                    onClick={() =>
                                                        removeOption(option.id)
                                                    }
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
