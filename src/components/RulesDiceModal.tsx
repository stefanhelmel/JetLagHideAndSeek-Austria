import { useStore } from "@nanostores/react";
import { BookText, Dices, ExternalLink, Search } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getAssetUrl } from "@/lib/austria-data";
import { rulesDiceModalOpen } from "@/lib/context";
import { CARD_DEFINITIONS } from "@/lib/deck";
import { gameSession } from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    GAME_SIZE_CONFIG,
    QUESTION_CATEGORIES,
    rollDice,
} from "@/lib/rules";

export const RulesDiceModal = () => {
    const open = useStore(rulesDiceModalOpen);
    const $session = useStore(gameSession);
    const { lang } = useI18n();
    const isDe = lang === "de";

    const [tab, setTab] = useState<"dice" | "rules" | "curses">("dice");
    const [search, setSearch] = useState("");
    const [lastRoll, setLastRoll] = useState<{
        rolls: number[];
        total: number;
    } | null>(null);

    const cfg = GAME_SIZE_CONFIG[$session.gameSize];
    const curses = CARD_DEFINITIONS.filter((c) => c.type === "curse").filter(
        (c) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            return (
                c.titleDe.toLowerCase().includes(q) ||
                c.titleEn.toLowerCase().includes(q) ||
                c.effectDe.toLowerCase().includes(q) ||
                c.effectEn.toLowerCase().includes(q)
            );
        },
    );

    const spottyCategories = [
        "1: Matching",
        "2: Measuring",
        "3: Radar",
        "4: Thermometer",
        isDe ? "5: Foto" : "5: Photo",
        isDe
            ? `6: ${$session.gameSize === "small" ? "Neu würfeln (S)" : "Tentakel"}`
            : `6: ${$session.gameSize === "small" ? "Reroll (S)" : "Tentacles"}`,
    ];

    return (
        <Dialog open={open} onOpenChange={(v) => rulesDiceModalOpen.set(v)}>
            <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <BookText className="h-5 w-5 text-amber-400" />
                        {isDe
                            ? "Offizielles Regelbuch & Würfel (Metrisch)"
                            : "Official Rulebook & Dice (Metric)"}
                    </DialogTitle>
                    <DialogDescription>
                        {isDe
                            ? `Aktuelle Größe: ${cfg.labelDe} · Hiding Zone ${cfg.hidingZoneRadiusMeters} m`
                            : `Current size: ${cfg.labelEn} · Hiding Zone ${cfg.hidingZoneRadiusMeters} m`}
                    </DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                    <a
                        href={getAssetUrl("manual")}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-600/50 bg-emerald-950/30 px-2 py-1.5 font-medium text-emerald-300 hover:bg-emerald-900/50"
                    >
                        <ExternalLink className="h-3 w-3" />
                        {isDe ? "App-Handbuch" : "Manual"}
                    </a>
                    <a
                        href={getAssetUrl("rules")}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-blue-600/50 bg-blue-950/30 px-2 py-1.5 font-medium text-blue-300 hover:bg-blue-900/50"
                    >
                        <ExternalLink className="h-3 w-3" />
                        {isDe ? "Regelbuch" : "Rulebook"}
                    </a>
                    <a
                        href={getAssetUrl("rules/questions")}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-sky-600/50 bg-sky-950/30 px-2 py-1.5 font-medium text-sky-300 hover:bg-sky-900/50"
                    >
                        <ExternalLink className="h-3 w-3" />
                        {isDe ? "80 Fragen" : "80 Questions"}
                    </a>
                    <a
                        href={getAssetUrl("rules/curses")}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-rose-600/50 bg-rose-950/30 px-2 py-1.5 font-medium text-rose-300 hover:bg-rose-900/50"
                    >
                        <ExternalLink className="h-3 w-3" />
                        {isDe ? "24 Flüche & Deck" : "24 Curses"}
                    </a>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                    <Button
                        size="sm"
                        variant={tab === "dice" ? "default" : "outline"}
                        onClick={() => setTab("dice")}
                    >
                        <Dices className="h-3.5 w-3.5 mr-1" />
                        {isDe ? "2× W6 Würfel" : "2× d6 Dice"}
                    </Button>
                    <Button
                        size="sm"
                        variant={tab === "rules" ? "default" : "outline"}
                        onClick={() => setTab("rules")}
                    >
                        {isDe ? "Kurzregeln" : "Quick Rules"}
                    </Button>
                    <Button
                        size="sm"
                        variant={tab === "curses" ? "default" : "outline"}
                        onClick={() => setTab("curses")}
                    >
                        {isDe ? "24 Flüche" : "24 Curses"}
                    </Button>
                </div>

                {tab === "dice" && (
                    <div className="space-y-4 py-2">
                        <div className="flex gap-2">
                            <Button
                                className="flex-1"
                                onClick={() => setLastRoll(rollDice(1))}
                            >
                                1× W6
                            </Button>
                            <Button
                                className="flex-1"
                                onClick={() => setLastRoll(rollDice(2))}
                            >
                                2× W6
                            </Button>
                        </div>

                        {lastRoll && (
                            <div className="rounded-xl border bg-muted/40 p-4 text-center space-y-2">
                                <div className="flex items-center justify-center gap-3">
                                    {lastRoll.rolls.map((r, i) => (
                                        <span
                                            key={i}
                                            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-500 bg-slate-900 text-2xl font-bold text-white"
                                        >
                                            {r}
                                        </span>
                                    ))}
                                </div>
                                <div className="text-sm font-semibold">
                                    {isDe ? "Summe:" : "Total:"}{" "}
                                    {lastRoll.total}
                                    {lastRoll.rolls.length === 2 && (
                                        <span
                                            className={`ml-2 text-xs ${
                                                lastRoll.total >= 7
                                                    ? "text-emerald-400"
                                                    : "text-rose-400"
                                            }`}
                                        >
                                            (Jammed Door:{" "}
                                            {lastRoll.total >= 7
                                                ? "7+ OK!"
                                                : "<7 Blocked"}
                                            )
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="rounded-lg border p-3 text-xs space-y-1">
                            <div className="font-semibold">
                                {isDe
                                    ? "Spotty Memory (1W6 Kategorien):"
                                    : "Spotty Memory (1d6 Categories):"}
                            </div>
                            <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                                {spottyCategories.map((c) => (
                                    <span key={c}>{c}</span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {tab === "rules" && (
                    <div className="flex-1 overflow-y-auto space-y-2 text-xs pr-1">
                        <div className="rounded-lg border p-2.5 space-y-1">
                            <div className="font-semibold text-sm">
                                {isDe
                                    ? "Spielgrößen (Metrische Edition)"
                                    : "Game Sizes (Metric Edition)"}
                            </div>
                            <p>
                                • <b>S:</b> 30 Min. Versteckzeit · 500 m Zone ·
                                Foto 10 Min. · Move 10 Min. · Keine Tentakel
                            </p>
                            <p>
                                • <b>M:</b> 60 Min. Versteckzeit · 500 m Zone ·
                                Foto 10 Min. · Move 20 Min.
                            </p>
                            <p>
                                • <b>L:</b> 180 Min. Versteckzeit · 1 km Zone ·
                                Foto 20 Min. · Move 60 Min.
                            </p>
                        </div>

                        <div className="rounded-lg border p-2.5 space-y-1">
                            <div className="font-semibold text-sm">
                                {isDe
                                    ? "Fragen, Zeitlimits & Kosten"
                                    : "Questions, Limits & Card Costs"}
                            </div>
                            {Object.values(QUESTION_CATEGORIES).map((c) => (
                                <p key={c.id}>
                                    • <b>{isDe ? c.labelDe : c.labelEn}:</b>{" "}
                                    {c.draw} {isDe ? "ziehen" : "draw"},{" "}
                                    {c.keep} {isDe ? "behalten" : "keep"} ·{" "}
                                    {c.timeLimitMinSmallMed} Min. (L:{" "}
                                    {c.timeLimitMinLarge} Min.)
                                </p>
                            ))}
                            <p className="text-muted-foreground pt-1">
                                {isDe
                                    ? "Erneutes Fragen kostet n× separat (z.B. 2× je 3 ziehen/1 behalten). Bei Fristüberschreitung pausiert die Versteck-Uhr und es gibt keine Karten."
                                    : "Re-asking multiplies separate draws (e.g. 2× Draw 3 Keep 1). Missing the deadline pauses the hiding clock and forfeits cards."}
                            </p>
                        </div>

                        <div className="rounded-lg border p-2.5 space-y-1">
                            <div className="font-semibold text-sm">
                                {isDe
                                    ? "Endgame, Versteck & Fangen"
                                    : "Endgame, Hiding Spot & Catching"}
                            </div>
                            <p>
                                {isDe
                                    ? "• Versteck muss auf einer Transit-Station des Spiels zentriert sein und bis zu 3 m an einem markierten Weg/Straße liegen (öffentlich zugänglich)."
                                    : "• Hiding zone is centered on a transit station; final spot must be publicly accessible and within 3 m of a marked path/road."}
                            </p>
                            <p>
                                {isDe
                                    ? "• Endgame beginnt, sobald Sucher in der Zone sind UND das Öffi verlassen haben. Verstecker darf sich danach nicht mehr bewegen."
                                    : "• Endgame begins once seekers enter the hiding zone and leave transit. Hider must stay put until found."}
                            </p>
                            <p>
                                {isDe
                                    ? "• Gefunden: Sucher innerhalb von 2 m + Verstecker erkannt. Kein Google Street View!"
                                    : "• Found: seekers within 2 m and have spotted the hider. No Google Street View!"}
                            </p>
                        </div>
                    </div>
                )}

                {tab === "curses" && (
                    <div className="flex-1 flex flex-col gap-2 overflow-hidden">
                        <div className="relative">
                            <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={
                                    isDe ? "Fluch suchen..." : "Search curses..."
                                }
                                className="pl-8 h-9"
                            />
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                            {curses.map((c) => (
                                <div
                                    key={c.id}
                                    className="rounded-lg border p-2.5 text-xs space-y-1"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold text-sm">
                                            {isDe ? c.titleDe : c.titleEn}
                                        </span>
                                        {c.blocksQuestionsOrTransit && (
                                            <Badge
                                                variant="destructive"
                                                className="text-[10px]"
                                            >
                                                {isDe ? "Blockierend" : "Blocking"}
                                            </Badge>
                                        )}
                                    </div>
                                    <p>
                                        {isDe ? c.effectDe : c.effectEn}
                                    </p>
                                    {(c.castingCostDe || c.castingCostEn) && (
                                        <p className="text-amber-400">
                                            {isDe ? "Kosten:" : "Cost:"}{" "}
                                            {isDe
                                                ? c.castingCostDe
                                                : c.castingCostEn}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
