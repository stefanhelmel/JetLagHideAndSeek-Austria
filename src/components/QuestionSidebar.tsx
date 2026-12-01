import { useStore } from "@nanostores/react";
import { Inbox, RotateCcw, SidebarCloseIcon } from "lucide-react";
import { toast } from "react-toastify";

import { Button } from "@/components/ui/button";
import {
    Sidebar,
    SidebarContent,
    SidebarContext,
    SidebarGroup,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from "@/components/ui/sidebar-l";
import {
    autoSave,
    investigationModalOpen,
    isLoading,
    playerRole,
    questions,
    resetMapState,
    save,
    triggerLocalRefresh,
} from "@/lib/context";
import { gameSession } from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";

import { AddQuestionDialog } from "./AddQuestionDialog";
import {
    MatchingQuestionComponent,
    MeasuringQuestionComponent,
    RadiusQuestionComponent,
    TentacleQuestionComponent,
    ThermometerQuestionComponent,
} from "./QuestionCards";

export const QuestionSidebar = () => {
    useStore(triggerLocalRefresh);
    const $questions = useStore(questions);
    const $autoSave = useStore(autoSave);
    const $isLoading = useStore(isLoading);
    const $role = useStore(playerRole);
    const $session = useStore(gameSession);
    const { lang, t } = useI18n();
    const isDe = lang === "de";

    const handleResetMap = () => {
        if (
            window.confirm(
                isDe
                    ? "Alle Fragen & Markierungen von der Karte löschen?"
                    : "Clear all questions & overlays from the map?",
            )
        ) {
            resetMapState();
            toast.info(
                isDe ? "Karte zurückgesetzt" : "Map cleared",
                { autoClose: 2000 },
            );
        }
    };

    return (
        <Sidebar>
            <div className="flex items-center justify-between gap-2 px-3 pt-4 pb-2">
                <h2 className="font-poppins text-xl font-semibold truncate">
                    {$role === "hider"
                        ? isDe
                            ? "Karten-Verlauf"
                            : "Map History"
                        : t.questionsHeading}
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                    {$questions.length > 0 && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs gap-1"
                            onClick={handleResetMap}
                            title={
                                isDe
                                    ? "Karte zurücksetzen"
                                    : "Reset map overlays"
                            }
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{isDe ? "Reset" : "Reset"}</span>
                        </Button>
                    )}
                    <SidebarCloseIcon
                        className="visible md:hidden cursor-pointer ml-1"
                        onClick={() => {
                            SidebarContext.get().setOpenMobile(false);
                        }}
                    />
                </div>
            </div>
            <SidebarContent>
                {$role === "hider" && $questions.length === 0 && (
                    <div className="px-4 py-6 text-xs text-muted-foreground space-y-2">
                        <p>
                            {isDe
                                ? "Du bist Verstecker. Beantwortete Karten-Fragen der Sucher erscheinen hier automatisch."
                                : "You are the Hider. Answered map questions from Seekers appear here automatically."}
                        </p>
                    </div>
                )}
                {$questions.map((question) => {
                    switch (question.id) {
                        case "radius":
                            return (
                                <RadiusQuestionComponent
                                    data={question.data}
                                    key={question.key}
                                    questionKey={question.key}
                                />
                            );
                        case "thermometer":
                            return (
                                <ThermometerQuestionComponent
                                    data={question.data}
                                    key={question.key}
                                    questionKey={question.key}
                                />
                            );
                        case "tentacles":
                            return (
                                <TentacleQuestionComponent
                                    data={question.data}
                                    key={question.key}
                                    questionKey={question.key}
                                />
                            );
                        case "matching":
                            return (
                                <MatchingQuestionComponent
                                    data={question.data}
                                    key={question.key}
                                    questionKey={question.key}
                                />
                            );
                        case "measuring":
                            return (
                                <MeasuringQuestionComponent
                                    data={question.data}
                                    key={question.key}
                                    questionKey={question.key}
                                />
                            );
                        default:
                            return null;
                    }
                })}
            </SidebarContent>
            <SidebarGroup>
                <SidebarGroupContent>
                    <SidebarMenu data-tutorial-id="add-questions-buttons">
                        {$role === "hider" ? (
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    className="bg-amber-600 hover:bg-amber-700 text-white font-medium"
                                    onClick={() => {
                                        SidebarContext.get().setOpenMobile(false);
                                        investigationModalOpen.set(true);
                                    }}
                                >
                                    <Inbox className="h-4 w-4 mr-1.5" />
                                    {isDe
                                        ? `Fragen-Posteingang (${$session.questionLog.length})`
                                        : `Question Inbox (${$session.questionLog.length})`}
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        ) : (
                            <SidebarMenuItem>
                                <AddQuestionDialog>
                                    <SidebarMenuButton disabled={$isLoading}>
                                        {t.addQuestion}
                                    </SidebarMenuButton>
                                </AddQuestionDialog>
                            </SidebarMenuItem>
                        )}
                        {$questions.length > 0 && (
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    className="bg-rose-700/80 hover:bg-rose-700 text-white"
                                    onClick={handleResetMap}
                                >
                                    <RotateCcw className="h-4 w-4 mr-1.5" />
                                    {isDe
                                        ? "Karte zurücksetzen"
                                        : "Reset Map"}
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )}
                        {!$autoSave && (
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    className="bg-blue-600 p-2 rounded-md font-semibold font-poppins transition-shadow duration-500"
                                    onClick={save}
                                    disabled={$isLoading}
                                >
                                    {t.save}
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )}
                    </SidebarMenu>
                </SidebarGroupContent>
            </SidebarGroup>
        </Sidebar>
    );
};
