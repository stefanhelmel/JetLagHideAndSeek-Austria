import { useStore } from "@nanostores/react";
import {
    AlertTriangle,
    Check,
    Clock,
    Layers,
    RefreshCw,
    Settings2,
    Sparkles,
    Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "react-toastify";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    hiderAnchorStation,
    hiderDeckModalOpen,
} from "@/lib/context";
import {
    calculateHandTimeBonusMinutes,
    CARD_DEF_BY_ID,
    CARD_DEFINITIONS,
    cardMode,
    confirmKeepFromDraw,
    type DeckCard,
    discardCardFromHand,
    getTimeBonusMinutes,
    hiderDeckState,
    playCurseCard,
    playPowerupCard,
    resetDeckForNewRound,
} from "@/lib/deck";
import {
    gameSession,
    hasActiveBlockingCurse,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    broadcastCurseCast,
    broadcastGameSessionSync,
    broadcastMovePlayed,
    randomizeActiveQuestion,
    vetoActiveQuestion,
} from "@/lib/room";
import {
    GAME_SIZE_CONFIG,
    isQuestionAvailableForSize,
    OFFICIAL_QUESTIONS,
    type QuestionCategory,
    rollDice,
} from "@/lib/rules";

export const HiderDeckModal = () => {
    const open = useStore(hiderDeckModalOpen);
    const $deckState = useStore(hiderDeckState);
    const $mode = useStore(cardMode);
    const $session = useStore(gameSession);
    const $anchorStation = useStore(hiderAnchorStation);
    const { lang } = useI18n();
    const isDe = lang === "de";

    const [selectedKeepIds, setSelectedKeepIds] = useState<string[]>([]);
    const [showCustomizer, setShowCustomizer] = useState(false);

    // Interactive play dialogs
    const [pendingActionCard, setPendingActionCard] = useState<DeckCard | null>(
        null,
    );
    const [pickedHandIds, setPickedHandIds] = useState<string[]>([]);
    const [moveStationInput, setMoveStationInput] = useState("");
    const [drainedPicks, setDrainedPicks] = useState<string[]>([]);
    const [physicalCurseId, setPhysicalCurseId] = useState("jammed-door");

    const isEndgame = $session.phase === "endgame";
    const blockingActive = hasActiveBlockingCurse($session);
    const sizeCfg = GAME_SIZE_CONFIG[$session.gameSize];
    const totalBonusMin =
        $mode === "digital"
            ? calculateHandTimeBonusMinutes($deckState.hand, $session.gameSize)
            : $session.manualBonusMinutes;

    const overLimit = $deckState.hand.length > $deckState.maxHandSize;

    const toggleKeepPick = (id: string, maxKeep: number) => {
        setSelectedKeepIds((prev) => {
            if (prev.includes(id)) return prev.filter((x) => x !== id);
            if (prev.length >= maxKeep) {
                return [...prev.slice(1), id];
            }
            return [...prev, id];
        });
    };

    const handleConfirmDraw = () => {
        const res = confirmKeepFromDraw(selectedKeepIds);
        if (!res.ok) {
            toast.warn(res.error);
            return;
        }
        setSelectedKeepIds([]);
    };

    const handleCardPlayClick = async (card: DeckCard) => {
        const def = CARD_DEF_BY_ID[card.defId];
        if (!def) return;

        if (card.type === "powerup") {
            if (card.defId === "veto") {
                if (!$session.activeQuestion) {
                    toast.warn(
                        isDe
                            ? "Veto kann nur als Antwort auf eine aktive Frage gespielt werden."
                            : "Veto can only be played in response to an active question.",
                    );
                    return;
                }
                const res = playPowerupCard(card.instanceId);
                if (!res.ok) {
                    toast.error(isDe ? res.errorDe : res.errorEn);
                    return;
                }
                await vetoActiveQuestion($session.activeQuestion.requestId);
                return;
            }
            if (card.defId === "randomize") {
                if (!$session.activeQuestion) {
                    toast.warn(
                        isDe
                            ? "Randomize kann nur als Antwort auf eine aktive Frage gespielt werden."
                            : "Randomize can only be played in response to an active question.",
                    );
                    return;
                }
                const ok = await randomizeActiveQuestion(
                    $session.activeQuestion.requestId,
                );
                if (ok) {
                    playPowerupCard(card.instanceId);
                }
                return;
            }
            if (card.defId === "expand-1") {
                const res = playPowerupCard(card.instanceId);
                if (!res.ok) {
                    toast.error(isDe ? res.errorDe : res.errorEn);
                } else {
                    toast.success(
                        isDe
                            ? "1 Karte gezogen & Handlimit +1!"
                            : "Drew 1 card & expanded hand limit +1!",
                    );
                }
                return;
            }
            // draw-2, draw-3, duplicate, move require sub-selection
            setPendingActionCard(card);
            setPickedHandIds([]);
            setMoveStationInput(
                card.defId === "move" ? $anchorStation?.name || "" : "",
            );
            return;
        }

        if (card.type === "curse") {
            if (def.blockedInEndgame && isEndgame) {
                toast.error(
                    isDe
                        ? "Dieser Fluch ist im Endgame gesperrt."
                        : "This curse cannot be played during Endgame.",
                );
                return;
            }
            if (def.blocksQuestionsOrTransit && blockingActive) {
                toast.error(
                    isDe
                        ? "Es ist bereits ein blockierender Fluch aktiv!"
                        : "Another blocking curse is already active!",
                );
                return;
            }

            if (
                card.defId === "drained-brain" ||
                card.defId === "egg-partner" ||
                card.defId === "jammed-door" ||
                card.defId === "hidden-hangman" ||
                card.defId === "urban-explorer" ||
                card.defId === "spotty-memory" ||
                card.defId === "lemon-phylactery" ||
                card.defId === "right-turn" ||
                card.defId === "overflowing-chalice"
            ) {
                setPendingActionCard(card);
                setPickedHandIds([]);
                setDrainedPicks([]);
                return;
            }

            await executeCastCurse(card);
        }
    };

    const executeCastCurse = async (
        card: DeckCard,
        costDiscardIds: string[] = [],
        bannedIds?: string[],
    ) => {
        const res = playCurseCard(card.instanceId, {
            hasActiveBlockingCurse: blockingActive,
            isEndgame,
            costDiscardIds,
        });
        if (!res.ok || !res.def) {
            toast.error(isDe ? res.errorDe : res.errorEn);
            return;
        }

        const def = res.def;
        const sizeIdx =
            $session.gameSize === "small"
                ? 0
                : $session.gameSize === "medium"
                  ? 1
                  : 2;
        const expiresAt = def.durationMinutesBySize
            ? Date.now() + def.durationMinutesBySize[sizeIdx] * 60_000
            : undefined;

        let spottyCat: QuestionCategory | null | undefined;
        if (def.id === "spotty-memory") {
            const cats: QuestionCategory[] = [
                "matching",
                "measuring",
                "radar",
                "thermometer",
                "photo",
                "tentacles",
            ];
            let roll = rollDice(1).rolls[0];
            while (roll === 6 && $session.gameSize === "small") {
                roll = rollDice(1).rolls[0];
            }
            spottyCat = cats[roll - 1];
        }

        await broadcastCurseCast(
            {
                id: `curse-${Date.now()}`,
                curseId: def.id,
                titleDe: def.titleDe,
                titleEn: def.titleEn,
                effectDe: def.effectDe,
                effectEn: def.effectEn,
                playedAt: Date.now(),
                expiresAt,
                blocksQuestionsOrTransit: Boolean(def.blocksQuestionsOrTransit),
                cleared: false,
            },
            {
                bannedCatalogIds: bannedIds,
                spottyMemoryDisabledCategory: spottyCat,
            },
        );
        setPendingActionCard(null);
        toast.success(
            isDe
                ? `Fluch gespielt: ${def.titleDe}`
                : `Curse played: ${def.titleEn}`,
        );
    };

    const handleConfirmSubAction = async () => {
        if (!pendingActionCard) return;
        const def = CARD_DEF_BY_ID[pendingActionCard.defId];
        if (!def) return;

        if (pendingActionCard.defId === "move") {
            if (!moveStationInput.trim()) {
                toast.warn(
                    isDe
                        ? "Bitte deine bisherige Station eingeben."
                        : "Enter your original station name.",
                );
                return;
            }
            const res = playPowerupCard(pendingActionCard.instanceId, {
                isEndgame,
            });
            if (!res.ok) {
                toast.error(isDe ? res.errorDe : res.errorEn);
                return;
            }
            await broadcastMovePlayed(moveStationInput.trim());
            setPendingActionCard(null);
            return;
        }

        if (
            pendingActionCard.defId === "draw-2" ||
            pendingActionCard.defId === "draw-3"
        ) {
            const res = playPowerupCard(pendingActionCard.instanceId, {
                discardIds: pickedHandIds,
            });
            if (!res.ok) {
                toast.error(isDe ? res.errorDe : res.errorEn);
                return;
            }
            setPendingActionCard(null);
            return;
        }

        if (pendingActionCard.defId === "duplicate") {
            const targetId = pickedHandIds[0];
            const target = $deckState.hand.find(
                (c) => c.instanceId === targetId,
            );
            if (!target) {
                toast.warn(
                    isDe
                        ? "Bitte Zielkarte wählen."
                        : "Please select a target card.",
                );
                return;
            }
            if (target.type === "powerup") {
                const res = playPowerupCard(pendingActionCard.instanceId, {
                    duplicateTargetId: target.instanceId,
                    isEndgame,
                });
                if (!res.ok) {
                    toast.error(isDe ? res.errorDe : res.errorEn);
                    return;
                }
                setPendingActionCard(null);
                toast.success("Duplicate!");
                return;
            }
            if (target.type === "curse") {
                const targetDef = CARD_DEF_BY_ID[target.defId];
                if (targetDef?.blocksQuestionsOrTransit && blockingActive) {
                    toast.error(
                        isDe
                            ? "Bereits ein blockierender Fluch aktiv!"
                            : "Blocking curse already active!",
                    );
                    return;
                }
                discardCardFromHand(pendingActionCard.instanceId);
                if (targetDef) {
                    const sizeIdx =
                        $session.gameSize === "small"
                            ? 0
                            : $session.gameSize === "medium"
                              ? 1
                              : 2;
                    const dupExpiresAt = targetDef.durationMinutesBySize
                        ? Date.now() +
                          targetDef.durationMinutesBySize[sizeIdx] * 60_000
                        : undefined;
                    await broadcastCurseCast({
                        id: `curse-dup-${Date.now()}`,
                        curseId: targetDef.id,
                        titleDe: `${targetDef.titleDe} (Kopie)`,
                        titleEn: `${targetDef.titleEn} (Duplicate)`,
                        effectDe: targetDef.effectDe,
                        effectEn: targetDef.effectEn,
                        playedAt: Date.now(),
                        expiresAt: dupExpiresAt,
                        blocksQuestionsOrTransit: Boolean(
                            targetDef.blocksQuestionsOrTransit,
                        ),
                        cleared: false,
                    });
                }
                setPendingActionCard(null);
                return;
            }
            toast.info(
                isDe
                    ? "Duplicate als Zeitbonus-Kopie einfach bis zum Rundenende auf der Hand behalten!"
                    : "Keep Duplicate in hand until round end to automatically double your best Time Bonus!",
            );
            setPendingActionCard(null);
            return;
        }

        if (pendingActionCard.defId === "drained-brain") {
            if (drainedPicks.length !== 3) {
                toast.warn(
                    isDe
                        ? "Wähle genau 3 Fragen aus verschiedenen Kategorien."
                        : "Select 3 questions from different categories.",
                );
                return;
            }
            const nextBanned = Array.from(
                new Set([...$session.bannedCatalogIds, ...drainedPicks]),
            );
            await executeCastCurse(pendingActionCard, [], nextBanned);
            return;
        }

        // Other curses with discard cost
        const needCount =
            pendingActionCard.defId === "egg-partner" ||
            pendingActionCard.defId === "jammed-door" ||
            pendingActionCard.defId === "hidden-hangman" ||
            pendingActionCard.defId === "urban-explorer"
                ? 2
                : 1;
        if (pickedHandIds.length !== needCount) {
            toast.warn(
                isDe
                    ? `Bitte genau ${needCount} Karte(n) als Kosten abwerfen.`
                    : `Select exactly ${needCount} card(s) to discard as cost.`,
            );
            return;
        }
        await executeCastCurse(pendingActionCard, pickedHandIds);
    };

    const otherHandCards = pendingActionCard
        ? $deckState.hand.filter(
              (c) => c.instanceId !== pendingActionCard.instanceId,
          )
        : [];

    const drainedCategoriesSelected = new Set(
        drainedPicks
            .map(
                (id) =>
                    OFFICIAL_QUESTIONS.find((q) => q.catalogId === id)
                        ?.category,
            )
            .filter(Boolean),
    );

    return (
        <Dialog open={open} onOpenChange={(v) => hiderDeckModalOpen.set(v)}>
            <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                            <Layers className="h-5 w-5 text-emerald-400" />
                            {isDe
                                ? "Verstecker-Deck (100 Karten)"
                                : "Hider Deck (100 Cards)"}
                        </span>
                        <div className="flex items-center gap-1.5">
                            <Badge variant="secondary" className="gap-1">
                                <Clock className="h-3 w-3 text-emerald-400" />+
                                {totalBonusMin} min
                            </Badge>
                            <Badge variant="outline">
                                {isDe ? "Hand:" : "Hand:"}{" "}
                                {$deckState.hand.length}/
                                {$deckState.maxHandSize}
                            </Badge>
                        </div>
                    </DialogTitle>
                    <DialogDescription>
                        {isDe
                            ? `55 Zeitbonus · 21 Powerups · 24 Flüche · Werte für ${sizeCfg.labelDe}`
                            : `55 Time Bonuses · 21 Powerups · 24 Curses · Scaled for ${sizeCfg.labelEn}`}
                    </DialogDescription>
                </DialogHeader>

                {/* Digital vs Physical toggle + Customizer */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex rounded-lg bg-muted p-1">
                        <button
                            type="button"
                            onClick={() => {
                                cardMode.set("digital");
                                void broadcastGameSessionSync();
                            }}
                            className={`rounded-md px-3 py-1 text-xs font-medium ${
                                $mode === "digital"
                                    ? "bg-background shadow"
                                    : "text-muted-foreground"
                            }`}
                        >
                            {isDe ? "Digitales Deck" : "Digital Deck"}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                cardMode.set("physical");
                                void broadcastGameSessionSync();
                            }}
                            className={`rounded-md px-3 py-1 text-xs font-medium ${
                                $mode === "physical"
                                    ? "bg-background shadow"
                                    : "text-muted-foreground"
                            }`}
                        >
                            {isDe ? "Echte Karten" : "Physical Cards"}
                        </button>
                    </div>

                    {$mode === "digital" && (
                        <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-xs">
                                {isDe ? "Stapel:" : "Deck:"}{" "}
                                {$deckState.deck.length}
                            </Badge>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs gap-1"
                                onClick={() =>
                                    setShowCustomizer(!showCustomizer)
                                }
                            >
                                <Settings2 className="h-3.5 w-3.5" />
                                {isDe ? "Anpassen" : "Customize"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs gap-1"
                                onClick={() => {
                                    resetDeckForNewRound();
                                    toast.info(
                                        isDe
                                            ? "Deck für neue Runde gemischt!"
                                            : "Deck reshuffled for new round!",
                                    );
                                }}
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                {isDe ? "Neu mischen" : "Reshuffle"}
                            </Button>
                        </div>
                    )}
                </div>

                {$mode === "physical" ? (
                    <div className="flex-1 overflow-y-auto space-y-3 py-2">
                        <div className="rounded-lg border p-3 text-xs space-y-2">
                            <div className="font-semibold text-sm">
                                {isDe
                                    ? "Echte-Karten-Modus aktiv"
                                    : "Physical Cards Mode Active"}
                            </div>
                            <p className="text-muted-foreground">
                                {isDe
                                    ? "Ziehe deine physischen Karten bei jeder Frage wie im Regelbuch angegeben (App erinnert dich nach jeder Antwort). Trage hier am Rundenende deine gesammelten Zeitbonus-Minuten ein:"
                                    : "Draw from your physical deck after each answer (the app reminds you of the exact draw/keep cost). Enter your Time Bonus minutes here for round scoring:"}
                            </p>
                            <div className="flex items-center gap-2">
                                <Label className="text-xs">
                                    {isDe
                                        ? "Zeitbonus-Minuten auf der Hand:"
                                        : "Time Bonus minutes in hand:"}
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    className="w-24 h-8"
                                    value={$session.manualBonusMinutes}
                                    onChange={(e) => {
                                        gameSession.set({
                                            ...$session,
                                            manualBonusMinutes: Math.max(
                                                0,
                                                parseInt(e.target.value, 10) ||
                                                    0,
                                            ),
                                        });
                                        void broadcastGameSessionSync();
                                    }}
                                />
                            </div>
                        </div>

                        {/* Cast Physical Curse Card so Seekers see it + timed curses auto-start! */}
                        <div className="rounded-lg border border-rose-500/40 bg-rose-950/15 p-3 text-xs space-y-2">
                            <div className="font-semibold text-sm text-rose-300">
                                ☠️{" "}
                                {isDe
                                    ? "Physischen Fluch ausspielen (startet Sucher-Timer)"
                                    : "Cast Physical Curse (Starts Seeker Timer)"}
                            </div>
                            <p className="text-muted-foreground">
                                {isDe
                                    ? "Wähle deinen ausgespielten Fluch aus, damit die Sucher sofort alarmiert werden und Zeit-Flüche automatisch herunterzählen:"
                                    : "Pick the physical curse you played so Seekers get alerted and timed curses start counting down automatically:"}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2">
                                <select
                                    value={physicalCurseId}
                                    onChange={(e) =>
                                        setPhysicalCurseId(e.target.value)
                                    }
                                    className="flex-1 h-8 rounded-md border border-input bg-background px-2 text-xs"
                                >
                                    {CARD_DEFINITIONS.filter(
                                        (c) => c.type === "curse",
                                    ).map((c) => {
                                        const sizeIdx =
                                            $session.gameSize === "small"
                                                ? 0
                                                : $session.gameSize === "medium"
                                                  ? 1
                                                  : 2;
                                        const dur = c.durationMinutesBySize
                                            ? ` (${c.durationMinutesBySize[sizeIdx]} min)`
                                            : "";
                                        return (
                                            <option key={c.id} value={c.id}>
                                                {isDe ? c.titleDe : c.titleEn}
                                                {dur}
                                            </option>
                                        );
                                    })}
                                </select>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    className="h-8 text-xs shrink-0"
                                    onClick={async () => {
                                        const def =
                                            CARD_DEF_BY_ID[physicalCurseId];
                                        if (!def) return;
                                        const sizeIdx =
                                            $session.gameSize === "small"
                                                ? 0
                                                : $session.gameSize === "medium"
                                                  ? 1
                                                  : 2;
                                        const expiresAt =
                                            def.durationMinutesBySize
                                                ? Date.now() +
                                                  def.durationMinutesBySize[
                                                      sizeIdx
                                                  ] *
                                                      60_000
                                                : undefined;
                                        await broadcastCurseCast({
                                            id: `curse-${Date.now()}`,
                                            curseId: def.id,
                                            titleDe: def.titleDe,
                                            titleEn: def.titleEn,
                                            effectDe: def.effectDe,
                                            effectEn: def.effectEn,
                                            playedAt: Date.now(),
                                            expiresAt,
                                            blocksQuestionsOrTransit: Boolean(
                                                def.blocksQuestionsOrTransit,
                                            ),
                                            cleared: false,
                                        });
                                        toast.success(
                                            isDe
                                                ? `Fluch aktiviert: ${def.titleDe}`
                                                : `Curse cast: ${def.titleEn}`,
                                        );
                                    }}
                                >
                                    {isDe ? "Fluch senden" : "Cast Curse"}
                                </Button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                        {showCustomizer && (
                            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                                <div className="text-xs font-semibold">
                                    {isDe
                                        ? "Flüche aktivieren/deaktivieren (z.B. Unguided Tourist in Wien / DE):"
                                        : "Toggle optional curses before reshuffling:"}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                                    {CARD_DEFINITIONS.filter(
                                        (c) => c.type === "curse",
                                    ).map((c) => {
                                        const enabled =
                                            !$deckState.disabledCurseIds.includes(
                                                c.id,
                                            );
                                        return (
                                            <label
                                                key={c.id}
                                                className="flex items-center gap-2 text-xs cursor-pointer"
                                            >
                                                <Checkbox
                                                    checked={enabled}
                                                    onCheckedChange={(v) => {
                                                        const nextDisabled = v
                                                            ? $deckState.disabledCurseIds.filter(
                                                                  (x) =>
                                                                      x !==
                                                                      c.id,
                                                              )
                                                            : [
                                                                  ...$deckState.disabledCurseIds,
                                                                  c.id,
                                                              ];
                                                        hiderDeckState.set({
                                                            ...$deckState,
                                                            disabledCurseIds:
                                                                nextDisabled,
                                                        });
                                                    }}
                                                />
                                                <span>
                                                    {isDe
                                                        ? c.titleDe
                                                        : c.titleEn}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Pending Draw Batch Picker */}
                        {$deckState.activeBatch && (
                            <div className="rounded-xl border-2 border-amber-500 bg-amber-950/30 p-3 space-y-2">
                                <div className="flex items-center justify-between text-sm font-semibold text-amber-300">
                                    <span className="flex items-center gap-1.5">
                                        <Sparkles className="h-4 w-4" />
                                        {isDe
                                            ? `Ziehe ${$deckState.activeBatch.draw}, behalte ${$deckState.activeBatch.keep}`
                                            : `Draw ${$deckState.activeBatch.draw}, Keep ${$deckState.activeBatch.keep}`}
                                    </span>
                                    {$deckState.pendingQueue.length > 0 && (
                                        <Badge variant="outline">
                                            +{$deckState.pendingQueue.length}{" "}
                                            {isDe ? "danach" : "queued"}
                                        </Badge>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {$deckState.activeBatch.drawnCards.map(
                                        (c) => {
                                            const def = CARD_DEF_BY_ID[c.defId];
                                            const selected =
                                                selectedKeepIds.includes(
                                                    c.instanceId,
                                                );
                                            const bonusMin =
                                                getTimeBonusMinutes(
                                                    c.defId,
                                                    $session.gameSize,
                                                );
                                            return (
                                                <button
                                                    key={c.instanceId}
                                                    type="button"
                                                    onClick={() =>
                                                        toggleKeepPick(
                                                            c.instanceId,
                                                            $deckState
                                                                .activeBatch!
                                                                .keep,
                                                        )
                                                    }
                                                    className={`rounded-lg border p-2.5 text-left text-xs transition ${
                                                        selected
                                                            ? "border-emerald-400 bg-emerald-950/60"
                                                            : "border-slate-700 bg-slate-900/70"
                                                    }`}
                                                >
                                                    <div className="font-semibold flex items-center justify-between">
                                                        <span>
                                                            {bonusMin > 0
                                                                ? `+${bonusMin} min Zeitbonus`
                                                                : isDe
                                                                  ? def?.titleDe
                                                                  : def?.titleEn}
                                                        </span>
                                                        {selected && (
                                                            <Check className="h-4 w-4 text-emerald-400" />
                                                        )}
                                                    </div>
                                                    <p className="mt-1 text-muted-foreground">
                                                        {isDe
                                                            ? def?.effectDe
                                                            : def?.effectEn}
                                                    </p>
                                                </button>
                                            );
                                        },
                                    )}
                                </div>
                                <Button
                                    size="sm"
                                    className="w-full bg-emerald-600 hover:bg-emerald-700"
                                    disabled={
                                        selectedKeepIds.length !==
                                        Math.min(
                                            $deckState.activeBatch.keep,
                                            $deckState.activeBatch.drawnCards
                                                .length,
                                        )
                                    }
                                    onClick={handleConfirmDraw}
                                >
                                    {isDe
                                        ? "Auswahl behalten"
                                        : "Keep Selected"}
                                </Button>
                            </div>
                        )}

                        {overLimit && (
                            <div className="flex items-center gap-2 rounded-lg border border-rose-500 bg-rose-950/40 p-2.5 text-xs text-rose-200">
                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                <span>
                                    {isDe
                                        ? `Handlimit überschritten (${$deckState.hand.length}/${$deckState.maxHandSize})! Spiele oder wirf sofort Karten ab.`
                                        : `Hand limit exceeded (${$deckState.hand.length}/${$deckState.maxHandSize})! Immediately play or discard down to ${$deckState.maxHandSize}.`}
                                </span>
                            </div>
                        )}

                        {/* Sub-action modal inline panel */}
                        {pendingActionCard && (
                            <div className="rounded-xl border-2 border-blue-500 bg-slate-900 p-3 space-y-2 text-xs">
                                <div className="flex items-center justify-between font-semibold text-sm">
                                    <span>
                                        {isDe
                                            ? CARD_DEF_BY_ID[
                                                  pendingActionCard.defId
                                              ]?.titleDe
                                            : CARD_DEF_BY_ID[
                                                  pendingActionCard.defId
                                              ]?.titleEn}
                                    </span>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                            setPendingActionCard(null)
                                        }
                                    >
                                        {isDe ? "Abbrechen" : "Cancel"}
                                    </Button>
                                </div>

                                {pendingActionCard.defId === "move" ? (
                                    <div className="space-y-2">
                                        <Label>
                                            {isDe
                                                ? "Name deiner bisherigen Station (wird an Sucher gesendet):"
                                                : "Original transit station name (sent to seekers):"}
                                        </Label>
                                        <Input
                                            value={moveStationInput}
                                            onChange={(e) =>
                                                setMoveStationInput(
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="z.B. U3 Neubaugasse"
                                        />
                                    </div>
                                ) : pendingActionCard.defId ===
                                  "drained-brain" ? (
                                    <div className="space-y-2">
                                        <p className="text-muted-foreground">
                                            {isDe
                                                ? "Wähle 3 Fragen aus 3 verschiedenen Kategorien (wirft gesamte Hand ab):"
                                                : "Pick 3 questions from 3 different categories (discards whole hand):"}
                                        </p>
                                        <div className="max-h-40 overflow-y-auto space-y-1">
                                            {OFFICIAL_QUESTIONS.filter(
                                                (q) =>
                                                    !q.austriaExtra &&
                                                    isQuestionAvailableForSize(
                                                        q,
                                                        $session.gameSize,
                                                    ) &&
                                                    !$session.bannedCatalogIds.includes(
                                                        q.catalogId,
                                                    ),
                                            ).map((q) => {
                                                const picked =
                                                    drainedPicks.includes(
                                                        q.catalogId,
                                                    );
                                                const catConflict =
                                                    !picked &&
                                                    drainedCategoriesSelected.has(
                                                        q.category,
                                                    );
                                                return (
                                                    <button
                                                        key={q.catalogId}
                                                        type="button"
                                                        disabled={catConflict}
                                                        onClick={() =>
                                                            setDrainedPicks(
                                                                (prev) =>
                                                                    prev.includes(
                                                                        q.catalogId,
                                                                    )
                                                                        ? prev.filter(
                                                                              (
                                                                                  x,
                                                                              ) =>
                                                                                  x !==
                                                                                  q.catalogId,
                                                                          )
                                                                        : prev.length >=
                                                                            3
                                                                          ? prev
                                                                          : [
                                                                                ...prev,
                                                                                q.catalogId,
                                                                            ],
                                                            )
                                                        }
                                                        className={`w-full rounded border px-2 py-1 text-left flex justify-between ${
                                                            picked
                                                                ? "border-blue-400 bg-blue-950/60"
                                                                : catConflict
                                                                  ? "opacity-40"
                                                                  : ""
                                                        }`}
                                                    >
                                                        <span>
                                                            {isDe
                                                                ? q.titleDe
                                                                : q.titleEn}
                                                        </span>
                                                        <span className="opacity-65">
                                                            {q.category}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <p className="text-muted-foreground">
                                            {pendingActionCard.defId ===
                                            "duplicate"
                                                ? isDe
                                                    ? "Zielkarte zum Kopieren wählen:"
                                                    : "Select card in hand to duplicate:"
                                                : isDe
                                                  ? "Karte(n) aus deiner Hand als Kosten/Abwurf wählen:"
                                                  : "Select card(s) from hand to discard as cost:"}
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            {otherHandCards.map((c) => {
                                                const d =
                                                    CARD_DEF_BY_ID[c.defId];
                                                const selected =
                                                    pickedHandIds.includes(
                                                        c.instanceId,
                                                    );
                                                const needed =
                                                    pendingActionCard.defId ===
                                                        "draw-3" ||
                                                    pendingActionCard.defId ===
                                                        "egg-partner" ||
                                                    pendingActionCard.defId ===
                                                        "jammed-door" ||
                                                    pendingActionCard.defId ===
                                                        "hidden-hangman" ||
                                                    pendingActionCard.defId ===
                                                        "urban-explorer"
                                                        ? 2
                                                        : 1;
                                                return (
                                                    <button
                                                        key={c.instanceId}
                                                        type="button"
                                                        onClick={() =>
                                                            setPickedHandIds(
                                                                (prev) =>
                                                                    prev.includes(
                                                                        c.instanceId,
                                                                    )
                                                                        ? prev.filter(
                                                                              (
                                                                                  x,
                                                                              ) =>
                                                                                  x !==
                                                                                  c.instanceId,
                                                                          )
                                                                        : prev.length >=
                                                                            needed
                                                                          ? [
                                                                                ...prev.slice(
                                                                                    1,
                                                                                ),
                                                                                c.instanceId,
                                                                            ]
                                                                          : [
                                                                                ...prev,
                                                                                c.instanceId,
                                                                            ],
                                                            )
                                                        }
                                                        className={`rounded border p-2 text-left ${
                                                            selected
                                                                ? "border-emerald-400 bg-emerald-950/50"
                                                                : "border-slate-700"
                                                        }`}
                                                    >
                                                        {isDe
                                                            ? d?.titleDe
                                                            : d?.titleEn}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <Button
                                    size="sm"
                                    className="w-full"
                                    onClick={() =>
                                        void handleConfirmSubAction()
                                    }
                                >
                                    {isDe ? "Ausführen" : "Confirm"}
                                </Button>
                            </div>
                        )}

                        {/* Hand Cards */}
                        {$deckState.hand.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-6">
                                {isDe
                                    ? "Noch keine Karten auf der Hand. Beantworte Sucher-Fragen, um Karten zu ziehen!"
                                    : "No cards in hand yet. Answer seeker questions to draw cards!"}
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {$deckState.hand.map((card) => {
                                    const def = CARD_DEF_BY_ID[card.defId];
                                    const bonusMin = getTimeBonusMinutes(
                                        card.defId,
                                        $session.gameSize,
                                    );
                                    const borderClass =
                                        card.type === "time"
                                            ? "border-emerald-600/60 bg-emerald-950/20"
                                            : card.type === "powerup"
                                              ? "border-sky-600/60 bg-sky-950/20"
                                              : "border-rose-600/60 bg-rose-950/20";
                                    return (
                                        <div
                                            key={card.instanceId}
                                            className={`rounded-lg border p-2.5 text-xs flex flex-col justify-between gap-2 ${borderClass}`}
                                        >
                                            <div>
                                                <div className="font-semibold text-sm flex items-center justify-between gap-1">
                                                    <span>
                                                        {bonusMin > 0
                                                            ? `+${bonusMin} min`
                                                            : isDe
                                                              ? def?.titleDe
                                                              : def?.titleEn}
                                                    </span>
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[10px]"
                                                    >
                                                        {card.type}
                                                    </Badge>
                                                </div>
                                                <p className="mt-1 text-muted-foreground">
                                                    {isDe
                                                        ? def?.effectDe
                                                        : def?.effectEn}
                                                </p>
                                                {(def?.castingCostDe ||
                                                    def?.castingCostEn) && (
                                                    <p className="mt-1 text-amber-400">
                                                        {isDe
                                                            ? `Kosten: ${def.castingCostDe}`
                                                            : `Cost: ${def.castingCostEn}`}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {card.type !== "time" && (
                                                    <Button
                                                        size="sm"
                                                        className="h-7 flex-1 text-xs"
                                                        onClick={() =>
                                                            void handleCardPlayClick(
                                                                card,
                                                            )
                                                        }
                                                    >
                                                        {isDe
                                                            ? "Spielen"
                                                            : "Play"}
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-7 px-2 text-xs text-muted-foreground"
                                                    onClick={() =>
                                                        discardCardFromHand(
                                                            card.instanceId,
                                                        )
                                                    }
                                                    title={
                                                        isDe
                                                            ? "Abwerfen"
                                                            : "Discard"
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
