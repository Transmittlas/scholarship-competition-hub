"use client";

import { Bookmark, Check } from "lucide-react";
import type { ReactElement } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import type { Opportunity } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";

export function SaveOpportunityButton({ opportunity, variant }: Readonly<{ opportunity: Opportunity; variant: "primary" | "secondary" }>): ReactElement {
  const { state, saveOpportunity } = useStudentPreview();
  return state.savedIds.includes(opportunity.id)
    ? <ButtonLink href="/board" variant={variant}><Check size={16} aria-hidden="true" />Saved</ButtonLink>
    : <Button type="button" variant={variant} aria-label={`Save ${opportunity.title}`} onClick={(): void => { saveOpportunity(opportunity.id); }}><Bookmark size={16} aria-hidden="true" />Save</Button>;
}
