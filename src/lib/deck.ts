import { persistentAtom } from "@nanostores/persistent";

import type { DrawBatchSpec, GameSize, QuestionCategory } from "@/lib/rules";
import { getDrawPlan } from "@/lib/rules";

export type CardMode = "digital" | "physical";

export type CardType = "time" | "powerup" | "curse";

export interface CardDefinition {
    id: string;
    type: CardType;
    count: number;
    titleDe: string;
    titleEn: string;
    effectDe: string;
    effectEn: string;
    castingCostDe?: string;
    castingCostEn?: string;
    durations?: [number, number, number];
    blocksQuestionsOrTransit?: boolean;
    blockedInEndgame?: boolean;
    durationMinutesBySize?: [number, number, number];
}

export interface DeckCard {
    instanceId: string;
    defId: string;
    type: CardType;
}

export interface PendingDrawBatch {
    draw: number;
    keep: number;
    drawnCards: DeckCard[];
    selectedIds: string[];
}

export interface HiderDeckState {
    deck: DeckCard[];
    hand: DeckCard[];
    discard: DeckCard[];
    maxHandSize: number;
    pendingQueue: DrawBatchSpec[];
    activeBatch: PendingDrawBatch | null;
    overflowingChaliceCharges: number;
    disabledCurseIds: string[];
}

export const cardMode = persistentAtom<CardMode>("jetlag_at_cardMode", "digital");

/**
 * Exact 100-card Official Deck split (verified from jetlag.denull.ru & Official Metric Rulebook):
 * - 55 Time Bonus cards (25 + 15 + 10 + 3 + 2)
 * - 21 Powerup cards (4 + 4 + 2 + 1 + 4 + 4 + 2)
 * - 24 Curse cards (1 each)
 */
export const CARD_DEFINITIONS: CardDefinition[] = [
    // ---- 55 TIME BONUSES ----
    {
        id: "time-1",
        type: "time",
        count: 25,
        durations: [2, 3, 5],
        titleDe: "Zeitbonus (+2/+3/+5 Min.)",
        titleEn: "Time Bonus (+2/+3/+5 min)",
        effectDe: "Bleibt am Rundenende in deiner Hand für Bonuszeit.",
        effectEn: "Keep in hand until round end to add bonus hiding time.",
    },
    {
        id: "time-2",
        type: "time",
        count: 15,
        durations: [4, 6, 10],
        titleDe: "Zeitbonus (+4/+6/+10 Min.)",
        titleEn: "Time Bonus (+4/+6/+10 min)",
        effectDe: "Bleibt am Rundenende in deiner Hand für Bonuszeit.",
        effectEn: "Keep in hand until round end to add bonus hiding time.",
    },
    {
        id: "time-3",
        type: "time",
        count: 10,
        durations: [6, 9, 15],
        titleDe: "Zeitbonus (+6/+9/+15 Min.)",
        titleEn: "Time Bonus (+6/+9/+15 min)",
        effectDe: "Bleibt am Rundenende in deiner Hand für Bonuszeit.",
        effectEn: "Keep in hand until round end to add bonus hiding time.",
    },
    {
        id: "time-4",
        type: "time",
        count: 3,
        durations: [8, 12, 20],
        titleDe: "Zeitbonus (+8/+12/+20 Min.)",
        titleEn: "Time Bonus (+8/+12/+20 min)",
        effectDe: "Bleibt am Rundenende in deiner Hand für Bonuszeit.",
        effectEn: "Keep in hand until round end to add bonus hiding time.",
    },
    {
        id: "time-5",
        type: "time",
        count: 2,
        durations: [12, 18, 30],
        titleDe: "Zeitbonus (+12/+18/+30 Min.)",
        titleEn: "Time Bonus (+12/+18/+30 min)",
        effectDe: "Bleibt am Rundenende in deiner Hand für Bonuszeit.",
        effectEn: "Keep in hand until round end to add bonus hiding time.",
    },

    // ---- 21 POWERUPS ----
    {
        id: "randomize",
        type: "powerup",
        count: 4,
        titleDe: "Randomize (Frage würfeln)",
        titleEn: "Randomize",
        effectDe:
            "Statt zu antworten: Sucher müssen zufällig eine andere ungestellte Frage derselben Kategorie fragen. Originalfrage bleibt ungestellt.",
        effectEn:
            "Play instead of answering: seekers must randomly pick a different unasked question from the same category. Original question is NOT marked asked.",
    },
    {
        id: "veto",
        type: "powerup",
        count: 4,
        titleDe: "Veto (Frage blocken)",
        titleEn: "Veto",
        effectDe:
            "Statt zu antworten: Keine Antwort, keine Karten für dich. Frage zählt als gestellt (kostet beim nächsten Mal doppelt).",
        effectEn:
            "Play instead of answering: seekers get no answer and you draw no cards. Question counts as asked (double cost to re-ask).",
    },
    {
        id: "duplicate",
        type: "powerup",
        count: 2,
        titleDe: "Duplicate (Karte kopieren)",
        titleEn: "Duplicate",
        effectDe:
            "Als Kopie einer beliebigen anderen Handkarte spielen (Original bleibt). Am Rundenende verdoppelt sie den höchsten Zeitbonus.",
        effectEn:
            "Play as an exact copy of another card in hand (original remains). If kept at round end, doubles a Time Bonus.",
    },
    {
        id: "move",
        type: "powerup",
        count: 1,
        durations: [10, 20, 60],
        blockedInEndgame: true,
        titleDe: "Move (Versteck wechseln · 10/20/60 Min.)",
        titleEn: "Move (10/20/60 min)",
        effectDe:
            "Gesamte Hand sofort abwerfen & bisherige Station nennen. Uhr pausiert für 10/20/60 Min. für eine neue Hiding-Zone (nicht im Endgame).",
        effectEn:
            "Immediately discard entire hand and reveal your original station. Timer pauses for 10/20/60 min to reach a new transit station (not in Endgame).",
    },
    {
        id: "draw-2",
        type: "powerup",
        count: 4,
        titleDe: "1 abwerfen, 2 ziehen",
        titleEn: "Discard 1, Draw 2",
        effectDe:
            "Wirf 1 andere Handkarte ab und ziehe 2 neue Karten. (Nicht spielbar ohne weitere Handkarte.)",
        effectEn:
            "Discard 1 other card from hand, then draw and keep 2 new cards.",
    },
    {
        id: "draw-3",
        type: "powerup",
        count: 4,
        titleDe: "2 abwerfen, 3 ziehen",
        titleEn: "Discard 2, Draw 3",
        effectDe:
            "Wirf 2 andere Handkarten ab und ziehe 3 neue Karten. (Nicht spielbar ohne 2 weitere Handkarten.)",
        effectEn:
            "Discard 2 other cards from hand, then draw and keep 3 new cards.",
    },
    {
        id: "expand-1",
        type: "powerup",
        count: 2,
        titleDe: "1 ziehen & Handlimit +1",
        titleEn: "Draw 1, Expand Hand +1",
        effectDe:
            "Ziehe 1 Karte und erhöhe dein Handlimit für diese Runde dauerhaft um +1 (bis zu 7 bzw. 8).",
        effectEn:
            "Draw 1 card and expand max hand size by +1 for the rest of the round (up to 7 or 8).",
    },

    // ---- 24 CURSES ----
    {
        id: "luxury-car",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Luxusautos",
        titleEn: "Curse of the Luxury Car",
        effectDe:
            "Fotografiere ein Auto. Sucher müssen ein teureres Auto (Listenpreis/Baujahr) fotografieren, bevor sie wieder fragen dürfen.",
        effectEn:
            "Take a photo of a car. Seekers must photograph a more expensive car (MSRP by year) before asking another question.",
        castingCostDe: "Foto eines Autos senden",
        castingCostEn: "A photo of a car",
    },
    {
        id: "bridge-troll",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Brückentrolls",
        titleEn: "Curse of the Bridge Troll",
        effectDe:
            "Sucher müssen ihre nächste Frage unter einer Brücke stehend stellen.",
        effectEn:
            "Seekers must ask their next question from under a bridge.",
        castingCostDe: "Sucher mind. 0,3 / 1,5 / 9,1 km entfernt",
        castingCostEn: "Seekers must be ≥ 0.3 / 1.5 / 9.1 km away",
    },
    {
        id: "drained-brain",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        titleDe: "Fluch des leeren Hirns",
        titleEn: "Curse of the Drained Brain",
        effectDe:
            "Wähle 3 Fragen aus verschiedenen Kategorien. Sucher dürfen diese für den Rest der Runde nicht mehr stellen.",
        effectEn:
            "Choose 3 questions in different categories. Seekers cannot ask them for the rest of the run.",
        castingCostDe: "Gesamte Hand abwerfen",
        castingCostEn: "Discard your hand",
    },
    {
        id: "water-weight",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch der Wasserlast",
        titleEn: "Curse of the Water Weight",
        effectDe:
            "Sucher müssen je 2 Liter neue Flüssigkeit besorgen und mitführen (Abstand max. 3 m), sonst +30/+30/+60 Min. Bonus.",
        effectEn:
            "Seekers must acquire and carry ≥2 L of liquid per seeker before asking again (if lost >3 m: +30/30/60 min bonus).",
        castingCostDe: "Sucher innerhalb 300 m eines Gewässers",
        castingCostEn: "Seekers within 300 m of a body of water",
    },
    {
        id: "zoologist",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Zoologen",
        titleEn: "Curse of the Zoologist",
        effectDe:
            "Fotografiere ein wildes Tier (Fisch, Vogel, Säuger, Reptil, Amphibie, Insekt). Sucher müssen dieselbe Kategorie fotografieren.",
        effectEn:
            "Photo a wild fish, bird, mammal, reptile, amphibian, or bug. Seekers must photo the same category before asking again.",
        castingCostDe: "Foto eines wilden Tieres",
        castingCostEn: "A photo of a wild animal",
    },
    {
        id: "egg-partner",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        blockedInEndgame: true,
        titleDe: "Fluch des Ei-Partners",
        titleEn: "Curse of the Egg Partner",
        effectDe:
            "Sucher müssen vor der nächsten Frage ein echtes Ei besorgen. Bricht es oder geht verloren: +30/+45/+60 Min. Bonus. (Nicht im Endgame.)",
        effectEn:
            "Seekers must acquire a real egg before asking again. If cracked or abandoned: +30/45/60 min bonus. (Not in Endgame.)",
        castingCostDe: "2 Karten abwerfen",
        castingCostEn: "Discard 2 cards",
    },
    {
        id: "jammed-door",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        durationMinutesBySize: [30, 60, 180],
        titleDe: "Fluch der klemmenden Tür",
        titleEn: "Curse of the Jammed Door",
        effectDe:
            "Für 0,5/1/3 Std.: Vor jeder Tür (Gebäude/Öffi) 2W6 werfen. Bei <7 kein Eintritt (5/10/15 Min. Cooldown pro Tür).",
        effectEn:
            "For 0.5/1/3 hrs, roll 2d6 before passing any doorway/vehicle door; <7 fails (5/10/15 min cooldown per door).",
        castingCostDe: "2 Karten abwerfen",
        castingCostEn: "Discard 2 cards",
    },
    {
        id: "spotty-memory",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        titleDe: "Fluch des löchrigen Gedächtnisses",
        titleEn: "Curse of Spotty Memory",
        effectDe:
            "Für den Rest der Runde ist immer 1 zufällig gewürfelte Fragen-Kategorie gesperrt (nach jeder Frage neu würfeln).",
        effectEn:
            "One die-rolled question category is disabled at all times (reroll after each question).",
        castingCostDe: "1 Zeitbonus-Karte abwerfen",
        castingCostEn: "Discard a Time Bonus card",
    },
    {
        id: "bird-guide",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        titleDe: "Fluch des Vogelführers",
        titleEn: "Curse of the Bird Guide",
        effectDe:
            "Filme einen Vogel durchgehend (max. 5/10/15 Min.). Sucher müssen einen Vogel mind. genauso lange am Stück filmen.",
        effectEn:
            "Film a bird continuously (up to 5/10/15 min). Seekers must film a bird for at least as long.",
        castingCostDe: "Vogel filmen",
        castingCostEn: "Film a bird",
    },
    {
        id: "unguided-tourist",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des verirrten Touristen",
        titleEn: "Curse of the Unguided Tourist",
        effectDe:
            "Sende ein Street-View-Bild im 150-m-Umkreis um die Sucher. Sie müssen den Ort ohne Internet finden, bevor sie fragen/fahren.",
        effectEn:
            "Send an unzoomed Street View shot within 150 m of seekers. They must find it IRL without internet before transit/questions.",
        castingCostDe: "Sucher müssen draußen sein",
        castingCostEn: "Seekers must be outside",
    },
    {
        id: "ransom-note",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Erpresserbriefs",
        titleEn: "Curse of the Ransom Note",
        effectDe:
            "Die nächste Frage der Sucher (mind. 5 Wörter) muss aus gefundenen Print-Buchstaben zusammengelegt werden.",
        effectEn:
            "Seekers' next question (≥5 words) must be composed from cut-out printed letters found in the wild.",
        castingCostDe: "„Ransom Note“ selbst als Erpresserbrief legen",
        castingCostEn: 'Spell "Ransom Note" as a ransom note',
    },
    {
        id: "mediocre-travel-agent",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des mittelmäßigen Reisebüros",
        titleEn: "Curse of the Mediocre Travel Agent",
        effectDe:
            "Wähle einen öffentlichen Ort in 400/400/500 m (Sucher nicht im Öffi): 5/5/10 Min. bleiben, 3 Urlaubsfotos & Souvenir mitbringen (+30/45/60 Min. bei Verlust).",
        effectEn:
            "Pick a public place within 400/400/500 m (seekers off transit). Spend 5/5/10 min, send 3 photos, keep souvenir (+30/45/60 min if lost).",
        castingCostDe: "Ziel muss weiter von dir weg sein als Sucher",
        castingCostEn: "Destination must be further from you than seekers",
    },
    {
        id: "impressionable-consumer",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des beeinflussbaren Konsumenten",
        titleEn: "Curse of the Impressionable Consumer",
        effectDe:
            "Sucher müssen einen Ort/Produkt aus einer Werbung (mind. 30 m entfernt gesehen) besuchen bzw. kaufen, bevor sie wieder fragen.",
        effectEn:
            "Seekers must visit a location or buy a product they saw advertised ≥30 m away before asking again.",
        castingCostDe: "Nächste Frage der Sucher ist gratis",
        castingCostEn: "Seekers' next question is free",
    },
    {
        id: "u-turn",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch der Kehrtwende",
        titleEn: "Curse of the U-Turn",
        effectDe:
            "Sucher müssen an der nächsten Station aussteigen (sofern in 0,5/0,5/1 Std. Anschluss besteht).",
        effectEn:
            "Seekers must disembark at the next stop (if served by another transit option within 0.5/0.5/1 hr).",
        castingCostDe: "Nächste Station der Sucher liegt weiter weg von dir",
        castingCostEn: "Seekers' next stop is further from you than they are",
    },
    {
        id: "cairn",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Steinmännchens",
        titleEn: "Curse of the Cairn",
        effectDe:
            "Staple Natursteine 5 Sek. lang freistehend. Sucher müssen denselben Turm bauen, bevor sie weiterfragen.",
        effectEn:
            "Stack found rocks freestanding for 5 s. Seekers must build an equally tall tower before asking again.",
        castingCostDe: "Steinturm bauen",
        castingCostEn: "Build a rock tower",
    },
    {
        id: "distant-cuisine",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch der fernen Küche",
        titleEn: "Curse of the Distant Cuisine",
        effectDe:
            "Finde ein Lokal eines fremden Landes. Sucher müssen ein Lokal eines mind. gleich weit entfernten Landes besuchen.",
        effectEn:
            "Find a restaurant serving food from a specific foreign country. Seekers must visit one from an equally or more distant country.",
        castingCostDe: "Du musst am Restaurant sein",
        castingCostEn: "You must be at the restaurant",
    },
    {
        id: "lemon-phylactery",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        blockedInEndgame: true,
        titleDe: "Fluch des Zitronen-Phylakterions",
        titleEn: "Curse of the Lemon Phylactery",
        effectDe:
            "Jeder Sucher muss eine echte Zitrone an Kleidung/Haut befestigen. Fällt sie ab: +30/+45/+60 Min. Bonus. (Nicht im Endgame.)",
        effectEn:
            "Each seeker must affix a real lemon to clothes/skin. If it detaches: +30/45/60 min bonus. (Not in Endgame.)",
        castingCostDe: "1 Powerup-Karte abwerfen",
        castingCostEn: "Discard a Powerup card",
    },
    {
        id: "gamblers-feet",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        durationMinutesBySize: [20, 40, 60],
        titleDe: "Fluch der Spielerfüße",
        titleEn: "Curse of the Gambler's Feet",
        effectDe:
            "Für 20/40/60 Min. müssen Sucher vor jedem Gehen 1W6 würfeln und dürfen nur so viele Schritte machen.",
        effectEn:
            "For 20/40/60 min, seekers must roll a d6 before taking steps and may only take that many steps.",
        castingCostDe: "1W6 würfeln (bei gerader Zahl wirkungslos)",
        castingCostEn: "Roll a die (if even, curse has no effect)",
    },
    {
        id: "hidden-hangman",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Galgenmännchens",
        titleEn: "Curse of the Hidden Hangman",
        effectDe:
            "Vor nächster Frage oder Fahrt müssen Sucher dich in Galgenmännchen (5-Buchstaben-Wort) besiegen. Antwortzeit max. 30 Sek.",
        effectEn:
            "Seekers must beat you in Hangman (5-letter word) before asking or boarding transit. 30 s response limit.",
        castingCostDe: "2 Karten abwerfen",
        castingCostEn: "Discard 2 cards",
    },
    {
        id: "endless-tumble",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des endlosen Würfelns",
        titleEn: "Curse of the Endless Tumble",
        effectDe:
            "Sucher müssen einen Würfel mind. 30 m weit rollen lassen und auf 5 oder 6 landen. Treffen sie jemanden: +10/+20/+30 Min.",
        effectEn:
            "Seekers must roll a die ≥30 m unaided and land on 5 or 6 before asking again (+10/20/30 min if hitting someone).",
        castingCostDe: "1W6 würfeln (bei 5 oder 6 wirkungslos)",
        castingCostEn: "Roll a die (if 5 or 6, no effect)",
    },
    {
        id: "right-turn",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        durationMinutesBySize: [20, 40, 60],
        titleDe: "Fluch des Rechtsabbiegens",
        titleEn: "Curse of the Right Turn",
        effectDe:
            "Für 20/40/60 Min. dürfen Sucher an Straßenkreuzungen nur rechts abbiegen (Sackgasse >300 m erlaubt 180°-Wende).",
        effectEn:
            "For 20/40/60 min, seekers can only turn right at street intersections (300 m dead-end allows 180°).",
        castingCostDe: "1 Karte abwerfen",
        castingCostEn: "Discard 1 card",
    },
    {
        id: "urban-explorer",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Stadtentdeckers",
        titleEn: "Curse of the Urban Explorer",
        effectDe:
            "Für den Rest der Runde dürfen Sucher im Öffi oder in Stationen/Bahnsteigen keine Fragen stellen.",
        effectEn:
            "For the rest of the run, seekers cannot ask questions while on transit or inside a station.",
        castingCostDe: "2 Karten abwerfen",
        castingCostEn: "Discard 2 cards",
    },
    {
        id: "overflowing-chalice",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: false,
        titleDe: "Fluch des überlaufenden Kelchs",
        titleEn: "Curse of the Overflowing Chalice",
        effectDe:
            "Für die nächsten 3 Fragen ziehst du jeweils 1 Karte zusätzlich (behalten bleibt gleich).",
        effectEn:
            "For the next 3 questions, draw (not keep) 1 additional card from the hider deck.",
        castingCostDe: "1 Karte abwerfen",
        castingCostEn: "Discard 1 card",
    },
    {
        id: "labyrinth",
        type: "curse",
        count: 1,
        blocksQuestionsOrTransit: true,
        titleDe: "Fluch des Labyrinths",
        titleEn: "Curse of the Labyrinth",
        effectDe:
            "Zeichne in 10/20/30 Min. ein lösbares Labyrinth ohne Internet. Sucher müssen es lösen, bevor sie wieder fragen.",
        effectEn:
            "Draw a solvable maze in 10/20/30 min without internet. Seekers must solve it before asking again.",
        castingCostDe: "Labyrinth zeichnen",
        castingCostEn: "Draw a maze",
    },
];

export const CARD_DEF_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
    CARD_DEFINITIONS.map((c) => [c.id, c]),
);

export function createOfficialDeck(disabledCurseIds: string[] = []): DeckCard[] {
    const disabled = new Set(disabledCurseIds);
    const cards: DeckCard[] = [];
    let idx = 0;
    for (const def of CARD_DEFINITIONS) {
        if (def.type === "curse" && disabled.has(def.id)) continue;
        for (let i = 0; i < def.count; i++) {
            idx++;
            cards.push({
                instanceId: `${def.id}#${i + 1}-${idx}`,
                defId: def.id,
                type: def.type,
            });
        }
    }
    return shuffleCards(cards);
}

export function shuffleCards<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function createInitialState(): HiderDeckState {
    return {
        deck: createOfficialDeck(),
        hand: [],
        discard: [],
        maxHandSize: 6,
        pendingQueue: [],
        activeBatch: null,
        overflowingChaliceCharges: 0,
        disabledCurseIds: [],
    };
}

export const hiderDeckState = persistentAtom<HiderDeckState>(
    "jetlag_at_hiderDeck_v1",
    createInitialState(),
    {
        encode: JSON.stringify,
        decode: (raw) => {
            try {
                const parsed = JSON.parse(raw) as HiderDeckState;
                if (!parsed || !Array.isArray(parsed.deck)) {
                    return createInitialState();
                }
                return parsed;
            } catch {
                return createInitialState();
            }
        },
    },
);

const SIZE_INDEX: Record<GameSize, 0 | 1 | 2> = {
    small: 0,
    medium: 1,
    large: 2,
};

export function getTimeBonusMinutes(defId: string, size: GameSize): number {
    const def = CARD_DEF_BY_ID[defId];
    if (!def || def.type !== "time" || !def.durations) return 0;
    return def.durations[SIZE_INDEX[size]];
}

/**
 * Official Rulebook:
 * - Only Time Bonus cards in hand at round end count.
 * - If Duplicate remains in hand at round end, it can copy any Time Bonus in hand, doubling it.
 */
export function calculateHandTimeBonusMinutes(
    hand: DeckCard[],
    size: GameSize,
): number {
    const bonuses = hand
        .filter((c) => c.type === "time")
        .map((c) => getTimeBonusMinutes(c.defId, size))
        .sort((a, b) => b - a);
    const base = bonuses.reduce((sum, v) => sum + v, 0);
    if (bonuses.length === 0) return 0;
    const duplicateCount = hand.filter((c) => c.defId === "duplicate").length;
    return base + duplicateCount * bonuses[0];
}

export function resetDeckForNewRound(disabledCurseIds?: string[]) {
    const currentDisabled =
        disabledCurseIds ?? hiderDeckState.get().disabledCurseIds;
    hiderDeckState.set({
        deck: createOfficialDeck(currentDisabled),
        hand: [],
        discard: [],
        maxHandSize: 6,
        pendingQueue: [],
        activeBatch: null,
        overflowingChaliceCharges: 0,
        disabledCurseIds: currentDisabled,
    });
}

function drawTopCards(
    state: HiderDeckState,
    count: number,
): { drawn: DeckCard[]; deck: DeckCard[]; discard: DeckCard[] } {
    let deck = [...state.deck];
    let discard = [...state.discard];
    const drawn: DeckCard[] = [];

    for (let i = 0; i < count; i++) {
        if (deck.length === 0 && discard.length > 0) {
            deck = shuffleCards(discard);
            discard = [];
        }
        if (deck.length === 0) break;
        const card = deck.shift()!;
        drawn.push(card);
    }
    return { drawn, deck, discard };
}

export function enqueueQuestionDraw(
    category: QuestionCategory,
    askCount: number,
) {
    const state = hiderDeckState.get();
    const chaliceActive = state.overflowingChaliceCharges > 0;
    const plan = getDrawPlan(category, askCount, chaliceActive);

    const nextState: HiderDeckState = {
        ...state,
        pendingQueue: [...state.pendingQueue, ...plan],
        overflowingChaliceCharges: chaliceActive
            ? Math.max(0, state.overflowingChaliceCharges - 1)
            : 0,
    };

    hiderDeckState.set(nextState);
    if (!nextState.activeBatch) {
        startNextDrawBatch();
    }
}

export function startNextDrawBatch() {
    const state = hiderDeckState.get();
    if (state.activeBatch || state.pendingQueue.length === 0) return;

    const [nextSpec, ...restQueue] = state.pendingQueue;
    const { drawn, deck, discard } = drawTopCards(state, nextSpec.draw);

    if (drawn.length === 0) {
        hiderDeckState.set({
            ...state,
            pendingQueue: restQueue,
        });
        return;
    }

    // If drawn <= keep (e.g. Photo: Draw 1 Keep 1), keep immediately or show batch if user prefers?
    // Showing batch only when user needs to pick (drawn.length > nextSpec.keep) is ultra fast,
    // and for Draw 1 Keep 1 we auto-keep cleanly!
    if (drawn.length <= nextSpec.keep) {
        hiderDeckState.set({
            ...state,
            deck,
            discard,
            hand: [...state.hand, ...drawn],
            pendingQueue: restQueue,
            activeBatch: null,
        });
        if (restQueue.length > 0) {
            startNextDrawBatch();
        }
        return;
    }

    hiderDeckState.set({
        ...state,
        deck,
        discard,
        pendingQueue: restQueue,
        activeBatch: {
            draw: nextSpec.draw,
            keep: nextSpec.keep,
            drawnCards: drawn,
            selectedIds: [],
        },
    });
}

export function confirmKeepFromDraw(selectedInstanceIds: string[]): {
    ok: boolean;
    error?: string;
} {
    const state = hiderDeckState.get();
    const batch = state.activeBatch;
    if (!batch) return { ok: false, error: "No active draw batch" };

    const expectedKeep = Math.min(batch.keep, batch.drawnCards.length);
    const uniqueIds = Array.from(new Set(selectedInstanceIds));
    if (uniqueIds.length !== expectedKeep) {
        return {
            ok: false,
            error: `Must keep exactly ${expectedKeep} card(s)`,
        };
    }

    const keepSet = new Set(uniqueIds);
    const kept = batch.drawnCards.filter((c) => keepSet.has(c.instanceId));
    const discarded = batch.drawnCards.filter((c) => !keepSet.has(c.instanceId));

    hiderDeckState.set({
        ...state,
        hand: [...state.hand, ...kept],
        discard: [...state.discard, ...discarded],
        activeBatch: null,
    });

    startNextDrawBatch();
    return { ok: true };
}

export function discardCardFromHand(instanceId: string) {
    const state = hiderDeckState.get();
    const card = state.hand.find((c) => c.instanceId === instanceId);
    if (!card) return;
    hiderDeckState.set({
        ...state,
        hand: state.hand.filter((c) => c.instanceId !== instanceId),
        discard: [...state.discard, card],
    });
}

export function playPowerupCard(
    instanceId: string,
    options?: {
        discardIds?: string[];
        duplicateTargetId?: string;
        isEndgame?: boolean;
    },
): {
    ok: boolean;
    errorDe?: string;
    errorEn?: string;
    playedDefId?: string;
    copiedDefId?: string;
} {
    const state = hiderDeckState.get();
    const card = state.hand.find((c) => c.instanceId === instanceId);
    if (!card || card.type !== "powerup") {
        return {
            ok: false,
            errorDe: "Karte nicht in der Hand.",
            errorEn: "Card not in hand.",
        };
    }

    let effectiveDefId = card.defId;
    let copiedDefId: string | undefined;

    if (card.defId === "duplicate") {
        if (!options?.duplicateTargetId) {
            return {
                ok: false,
                errorDe: "Bitte eine Handkarte zum Kopieren wählen.",
                errorEn: "Select another card in hand to duplicate.",
            };
        }
        const target = state.hand.find(
            (c) =>
                c.instanceId === options.duplicateTargetId &&
                c.instanceId !== instanceId,
        );
        if (!target) {
            return {
                ok: false,
                errorDe: "Zielkarte nicht in der Hand.",
                errorEn: "Target card not in hand.",
            };
        }
        copiedDefId = target.defId;
        effectiveDefId = target.defId;
    }

    if (effectiveDefId === "move") {
        if (options?.isEndgame) {
            return {
                ok: false,
                errorDe: "Move kann im Endgame nicht gespielt werden.",
                errorEn: "Move cannot be played during the Endgame.",
            };
        }
        // Discard entire hand
        hiderDeckState.set({
            ...state,
            hand: [],
            discard: [...state.discard, ...state.hand],
        });
        return { ok: true, playedDefId: "move", copiedDefId };
    }

    if (effectiveDefId === "draw-2" || effectiveDefId === "draw-3") {
        const neededDiscards = effectiveDefId === "draw-2" ? 1 : 2;
        const drawCount = effectiveDefId === "draw-2" ? 2 : 3;
        const otherHand = state.hand.filter((c) => c.instanceId !== instanceId);
        if (otherHand.length < neededDiscards) {
            return {
                ok: false,
                errorDe: `Nicht genug andere Handkarten (benötigt ${neededDiscards}).`,
                errorEn: `Not enough other cards in hand (need ${neededDiscards}).`,
            };
        }
        const discardIds = options?.discardIds ?? [];
        const validDiscards = otherHand.filter((c) =>
            discardIds.includes(c.instanceId),
        );
        if (validDiscards.length !== neededDiscards) {
            return {
                ok: false,
                errorDe: `Bitte genau ${neededDiscards} Karte(n) zum Abwerfen wählen.`,
                errorEn: `Select exactly ${neededDiscards} card(s) to discard.`,
            };
        }
        const removeSet = new Set([instanceId, ...discardIds]);
        const remainingHand = state.hand.filter(
            (c) => !removeSet.has(c.instanceId),
        );
        const discardedCards = state.hand.filter((c) =>
            removeSet.has(c.instanceId),
        );
        const { drawn, deck, discard } = drawTopCards(
            { ...state, discard: [...state.discard, ...discardedCards] },
            drawCount,
        );
        hiderDeckState.set({
            ...state,
            deck,
            discard,
            hand: [...remainingHand, ...drawn],
        });
        return { ok: true, playedDefId: effectiveDefId, copiedDefId };
    }

    if (effectiveDefId === "expand-1") {
        const remainingHand = state.hand.filter(
            (c) => c.instanceId !== instanceId,
        );
        const { drawn, deck, discard } = drawTopCards(
            { ...state, discard: [...state.discard, card] },
            1,
        );
        hiderDeckState.set({
            ...state,
            deck,
            discard,
            hand: [...remainingHand, ...drawn],
            maxHandSize: state.maxHandSize + 1,
        });
        return { ok: true, playedDefId: "expand-1", copiedDefId };
    }

    // veto, randomize, or duplicating a curse/time card
    hiderDeckState.set({
        ...state,
        hand: state.hand.filter((c) => c.instanceId !== instanceId),
        discard: [...state.discard, card],
    });
    return { ok: true, playedDefId: effectiveDefId, copiedDefId };
}

export function playCurseCard(
    instanceId: string,
    options?: {
        hasActiveBlockingCurse?: boolean;
        isEndgame?: boolean;
        costDiscardIds?: string[];
        discardWholeHand?: boolean;
    },
): {
    ok: boolean;
    errorDe?: string;
    errorEn?: string;
    def?: CardDefinition;
} {
    const state = hiderDeckState.get();
    const card = state.hand.find((c) => c.instanceId === instanceId);
    if (!card || card.type !== "curse") {
        return {
            ok: false,
            errorDe: "Fluchkarte nicht in der Hand.",
            errorEn: "Curse card not in hand.",
        };
    }

    const def = CARD_DEF_BY_ID[card.defId];
    if (!def) {
        return { ok: false, errorDe: "Unbekannter Fluch.", errorEn: "Unknown curse." };
    }

    if (def.blockedInEndgame && options?.isEndgame) {
        return {
            ok: false,
            errorDe: "Dieser Fluch kann im Endgame nicht gespielt werden.",
            errorEn: "This curse cannot be played during the Endgame.",
        };
    }

    if (def.blocksQuestionsOrTransit && options?.hasActiveBlockingCurse) {
        return {
            ok: false,
            errorDe:
                "Es ist bereits ein Fluch aktiv, der Fragen oder Öffi blockiert!",
            errorEn:
                "Another curse preventing questions or transit is already active!",
        };
    }

    if (card.defId === "drained-brain" || options?.discardWholeHand) {
        hiderDeckState.set({
            ...state,
            hand: [],
            discard: [...state.discard, ...state.hand],
        });
        return { ok: true, def };
    }

    const extraDiscardIds = options?.costDiscardIds ?? [];
    const removeSet = new Set([instanceId, ...extraDiscardIds]);
    const removed = state.hand.filter((c) => removeSet.has(c.instanceId));
    const remaining = state.hand.filter((c) => !removeSet.has(c.instanceId));

    hiderDeckState.set({
        ...state,
        hand: remaining,
        discard: [...state.discard, ...removed],
        overflowingChaliceCharges:
            card.defId === "overflowing-chalice"
                ? state.overflowingChaliceCharges + 3
                : state.overflowingChaliceCharges,
    });

    return { ok: true, def };
}
