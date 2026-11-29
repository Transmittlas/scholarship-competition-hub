"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import type { ChangeEvent, ReactElement } from "react";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { getTodayDate } from "../student.data";
import { getOpportunityStatus, getSampleEligibility } from "../student.logic";
import type { EligibilityStatus, Opportunity, OpportunityStatus } from "../student.types";
import { useStudentPreview } from "../StudentPreviewProvider";
import { OpportunityCard } from "./OpportunityCard";
import styles from "../student.module.css";

export function DiscoverOpportunities(): ReactElement {
  const { state, opportunities } = useStudentPreview();
  const [query, setQuery] = useState<string>("");
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<string>("open");
  const [eligibility, setEligibility] = useState<string>("all");
  const today: string = getTodayDate();
  const normalizedQuery: string = query.trim().toLowerCase();
  const visible: readonly Opportunity[] = opportunities.filter((item: Opportunity): boolean => {
    const itemStatus: OpportunityStatus = getOpportunityStatus(item, today);
    const itemEligibility: EligibilityStatus = getSampleEligibility(item, state.profile).status;
    return (category === "all" || item.category === category) && (status === "all" || itemStatus === status)
      && (eligibility === "all" || (itemStatus !== "results" && itemEligibility === eligibility))
      && `${item.title} ${item.organizer}`.toLowerCase().includes(normalizedQuery);
  });
  function clearFilters(): void { setQuery(""); setCategory("all"); setStatus("open"); setEligibility("all"); }

  return <>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>Find your next possibility</p><h1>Discover opportunities</h1><p>Start with open applications. Explore past listings and results when you need them.</p></div></div>
    <div className={styles.discoveryFilters}>
      <Field id="opportunity-search" label="Search opportunities" type="search" placeholder="Search title or organizer" value={query} onChange={(event: ChangeEvent<HTMLInputElement>): void => { setQuery(event.currentTarget.value); }} />
      <SelectField id="opportunity-category" label="Category" value={category} onChange={(event: ChangeEvent<HTMLSelectElement>): void => { setCategory(event.currentTarget.value); }}><option value="all">All categories</option><option value="scholarship">Scholarships</option><option value="competition">Competitions</option></SelectField>
      <SelectField id="opportunity-status" label="Application status" value={status} onChange={(event: ChangeEvent<HTMLSelectElement>): void => { setStatus(event.currentTarget.value); }}><option value="open">Open</option><option value="all">All statuses</option><option value="closed">Closed</option><option value="results">Results</option></SelectField>
      <SelectField id="opportunity-eligibility" label="Eligibility" value={eligibility} onChange={(event: ChangeEvent<HTMLSelectElement>): void => { setEligibility(event.currentTarget.value); }}><option value="all">All eligibility</option><option value="eligible">Eligible</option><option value="needs-review">Needs review</option><option value="not-eligible">Not eligible</option></SelectField>
    </div>
    <div className={styles.resultsHeading}><p role="status">{visible.length} {visible.length === 1 ? "listing" : "listings"}</p><button type="button" className={styles.textButton} onClick={clearFilters}>Clear filters</button></div>
    {visible.length > 0 ? <div className={styles.discoveryGrid}>{visible.map((item: Opportunity): ReactElement => <OpportunityCard key={item.id} opportunity={item} />)}</div> : <div className={styles.emptyState}><Search size={32} aria-hidden="true" /><h2>No opportunities found</h2><p>No listings match your search and filters. Try another search or return to open applications.</p><div className={styles.formActions}><Button type="button" variant="primary" onClick={clearFilters}>Clear filters</Button></div></div>}
  </>;
}
