import { persistentAtom } from "@nanostores/persistent";
import { useStore } from "@nanostores/react";

export type Language = "de" | "en";

export const language = persistentAtom<Language>("jetlag_at_lang", "de");

const de = {
    // App & Presets
    appTitle: "Jet Lag: Hide & Seek — Wien & Österreich",
    presetVienna: "Wien",
    presetAustria: "Österreich",
    presetViennaFull: "Wien (Klein/Mittel)",
    presetAustriaFull: "Österreich (Groß)",
    districtsToggle: "Bezirke",
    statesToggle: "Bundesländer",

    // Roles
    roleSeeker: "Sucher",
    roleHider: "Verstecker",
    roleSolo: "Solo-Karte",
    chooseRole: "Rolle wählen",

    // Room & Sync
    liveRoom: "Live-Raum",
    roomConnected: "Raum {code}",
    roomOffline: "Live-Raum",
    createRoom: "Raum erstellen",
    joinRoom: "Raum beitreten",
    roomCode: "Raum-Code",
    roomCodePlaceholder: "z.B. WIEN-4829",
    nickname: "Spitzname",
    nicknamePlaceholder: "Dein Name",
    createRoomBtn: "Neuen Live-Raum starten",
    joinRoomBtn: "Beitreten",
    leaveRoom: "Raum verlassen",
    copyInvite: "Einladungslink kopieren",
    inviteCopied: "Einladungslink kopiert!",
    shareWhatsApp: "Per WhatsApp teilen",
    scanQrJoin: "QR-Code scannen zum Beitreten",
    connectedPeers: "Spieler im Raum",
    connectionStatus: "Status",
    statusConnectedMqtt: "Live verbunden (MQTT + Lokal)",
    statusConnectedLocal: "Lokal verbunden (Warte auf Broker...)",
    statusConnecting: "Verbinde...",
    statusDisconnected: "Getrennt",
    autoReplyLabel: "Fragen automatisch beantworten",
    autoReplyHint:
        "Wenn aktiv, beantwortet dein Gerät Fragen der Sucher sofort automatisch (ohne dass dein Standort geteilt wird).",
    shareSeekerGpsLabel: "Mein Sucher-GPS im Raum teilen",
    shareSeekerGpsHint:
        "Zeigt den anderen Spielern deine ungefähre Position auf der Karte.",
    privacyNote:
        "Datenschutz: Der Standort des Versteckers verlässt NIEMALS sein Gerät — es wird nur Ja/Nein oder Wärmer/Kälter übertragen.",

    // Hider Controls
    lockSpotGps: "Versteck setzen (GPS)",
    lockSpotMap: "Auf Karte wählen",
    pickHiderHint: "Tippe auf die Karte, um dein Versteck zu setzen",
    hiderLockedAt: "Versteck: {place}",
    hiderUnlocked: "Kein Versteck gesetzt",
    unlockHiderSpot: "Versteck ändern",
    incomingQuestionsTitle: "Eingehende Fragen ({count})",
    autoVerdictLabel: "Auto-Auswertung:",
    sendAnswer: "Antwort senden",
    dismissQuestion: "Verwerfen",
    askedBy: "Von {name}",
    hiderSpotLockedToast: "Versteck gesetzt: {place}",

    // Seeker Quick Ask
    quickDistrict: "Bezirk",
    quickState: "Bundesland",
    quickRadius: "Radius",
    quickThermo: "Thermo",
    quickMore: "Mehr",
    askHider: "Verstecker fragen",
    addToMap: "Zur Karte hinzufügen",
    thermoPickEnd: "Zielpunkt wählen (auf Karte tippen)",
    thermoCancel: "Abbrechen",
    thermoReady: "Thermometer fragen",
    gpsActive: "GPS aktiv",
    gpsEnable: "GPS aktivieren",
    useMyGps: "Mein GPS",
    questionSentToRoom: "Frage an den Verstecker gesendet!",
    answerReceivedToast: "Antwort: {summary}",

    // Questions & Sidebars
    questionsHeading: "Fragen",
    addQuestion: "Frage hinzufügen",
    addQuestionDesc: "Wähle eine Frage für die Karte aus.",
    save: "Speichern",
    pasteQuestion: "Frage einfügen",
    sameViennaDistrict: "Gleicher Wiener Bezirk",
    sameViennaDistrictDesc: "Wiener Gemeindebezirk (1.–23.)",
    resultLabel: "Ergebnis",
    same: "Gleich",
    different: "Anders",
    within: "Innerhalb",
    outside: "Außerhalb",
    warmer: "Wärmer",
    colder: "Kälter",
    closer: "Näher",
    further: "Weiter weg",
    outsideViennaError: "Dieser Punkt liegt außerhalb von Wien!",
    outsideAustriaError: "Dieser Punkt liegt außerhalb dieses Gebiets!",
    zoneLabels: {
        2: "OSM Zone 2 (Land)",
        3: "OSM Zone 3",
        4: "Bundesland (OSM 4)",
        5: "OSM Zone 5",
        6: "Politischer Bezirk (OSM 6)",
        7: "OSM Zone 7",
        8: "Gemeinde (OSM 8)",
        9: "Wiener Gemeindebezirk (OSM 9)",
        10: "Katastralgemeinde / Zählbezirk (OSM 10)",
    },
    ubahnStation: "U-Bahn Station",
    supermarketAt: "Supermarkt (Billa / Spar / Hofer)",
    basemapAtLabel: "basemap.at (Österreich)",
    starUpstream: "Original-Repo auf GitHub (taibeled)",
} as const;

const en: typeof de = {
    // App & Presets
    appTitle: "Jet Lag: Hide & Seek — Vienna & Austria",
    presetVienna: "Vienna",
    presetAustria: "Austria",
    presetViennaFull: "Vienna (Small/Medium)",
    presetAustriaFull: "Austria (Large)",
    districtsToggle: "Districts",
    statesToggle: "States",

    // Roles
    roleSeeker: "Seeker",
    roleHider: "Hider",
    roleSolo: "Solo Map",
    chooseRole: "Choose Role",

    // Room & Sync
    liveRoom: "Live Room",
    roomConnected: "Room {code}",
    roomOffline: "Live Room",
    createRoom: "Create Room",
    joinRoom: "Join Room",
    roomCode: "Room Code",
    roomCodePlaceholder: "e.g. WIEN-4829",
    nickname: "Nickname",
    nicknamePlaceholder: "Your name",
    createRoomBtn: "Start New Live Room",
    joinRoomBtn: "Join Room",
    leaveRoom: "Leave Room",
    copyInvite: "Copy Invite Link",
    inviteCopied: "Invite link copied!",
    shareWhatsApp: "Share via WhatsApp",
    scanQrJoin: "Scan QR code to join",
    connectedPeers: "Players in room",
    connectionStatus: "Status",
    statusConnectedMqtt: "Live connected (MQTT + Local)",
    statusConnectedLocal: "Local connected (Waiting for broker...)",
    statusConnecting: "Connecting...",
    statusDisconnected: "Disconnected",
    autoReplyLabel: "Auto-answer incoming questions",
    autoReplyHint:
        "When enabled, your device evaluates and replies True/False automatically without sharing your coordinates.",
    shareSeekerGpsLabel: "Share my Seeker GPS in room",
    shareSeekerGpsHint:
        "Lets other players see your current position on the map.",
    privacyNote:
        "Privacy: The Hider's coordinates NEVER leave their device — only True/False or Warmer/Colder is sent.",

    // Hider Controls
    lockSpotGps: "Lock Spot (GPS)",
    lockSpotMap: "Pick on Map",
    pickHiderHint: "Tap the map to set your secret hiding spot",
    hiderLockedAt: "Hiding in: {place}",
    hiderUnlocked: "No hiding spot locked",
    unlockHiderSpot: "Change Spot",
    incomingQuestionsTitle: "Incoming Questions ({count})",
    autoVerdictLabel: "Auto-evaluated:",
    sendAnswer: "Send Answer",
    dismissQuestion: "Dismiss",
    askedBy: "From {name}",
    hiderSpotLockedToast: "Hiding spot locked: {place}",

    // Seeker Quick Ask
    quickDistrict: "District",
    quickState: "State",
    quickRadius: "Radius",
    quickThermo: "Thermo",
    quickMore: "More",
    askHider: "Ask Hider",
    addToMap: "Add to Map",
    thermoPickEnd: "Pick end point (tap map)",
    thermoCancel: "Cancel",
    thermoReady: "Ask Thermometer",
    gpsActive: "GPS on",
    gpsEnable: "Enable GPS",
    useMyGps: "Use My GPS",
    questionSentToRoom: "Question sent to Hider!",
    answerReceivedToast: "Answer: {summary}",

    // Questions & Sidebars
    questionsHeading: "Questions",
    addQuestion: "Add Question",
    addQuestionDesc: "Select which question type you would like to add.",
    save: "Save",
    pasteQuestion: "Paste Question",
    sameViennaDistrict: "Same Vienna District",
    sameViennaDistrictDesc: "Vienna Gemeindebezirk (1st–23rd)",
    resultLabel: "Result",
    same: "Same",
    different: "Different",
    within: "Inside",
    outside: "Outside",
    warmer: "Warmer",
    colder: "Colder",
    closer: "Closer",
    further: "Further",
    outsideViennaError: "This point is outside Vienna!",
    outsideAustriaError: "This point is outside this region!",
    zoneLabels: {
        2: "OSM Zone 2 (Country)",
        3: "OSM Zone 3",
        4: "Austrian State / Bundesland (OSM 4)",
        5: "OSM Zone 5",
        6: "Political District / Bezirk (OSM 6)",
        7: "OSM Zone 7",
        8: "Municipality / Gemeinde (OSM 8)",
        9: "Vienna District / Gemeindebezirk (OSM 9)",
        10: "Sub-district / Zählbezirk (OSM 10)",
    },
    ubahnStation: "U-Bahn Station",
    supermarketAt: "Supermarket (Billa / Spar / Hofer)",
    basemapAtLabel: "basemap.at (Austria)",
    starUpstream: "Upstream Repo on GitHub (taibeled)",
} as unknown as typeof de;

export const translations = { de, en } as const;
export type TranslationDict = typeof de;

export function formatMsg(
    template: string,
    vars?: Record<string, string | number>,
): string {
    if (!vars) return template;
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
        template,
    );
}

export function getTranslations(lang: Language = language.get()): TranslationDict {
    return translations[lang] || translations.de;
}

export function useI18n() {
    const lang = useStore(language);
    const dict = getTranslations(lang);
    return {
        lang,
        setLang: (next: Language) => language.set(next),
        toggleLang: () => language.set(lang === "de" ? "en" : "de"),
        t: dict,
        fmt: formatMsg,
    };
}
