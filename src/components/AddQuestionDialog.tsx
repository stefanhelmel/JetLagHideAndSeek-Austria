import React from "react";

import { SidebarContext } from "@/components/ui/sidebar-l";
import { investigationModalOpen } from "@/lib/context";

export const AddQuestionDialog = ({
    children,
}: {
    children: React.ReactNode;
}) => {
    const handleOpenWizard = () => {
        try {
            SidebarContext.get().setOpenMobile(false);
        } catch {
            // Sidebar context optional when triggered outside mobile sidebar
        }
        investigationModalOpen.set(true);
    };

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={handleOpenWizard}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOpenWizard();
                }
            }}
        >
            {children}
        </div>
    );
};
