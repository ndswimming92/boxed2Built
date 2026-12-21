/** The heading a public page is showing in place of its built-in one. */
export interface LivePageHeading {
  page_path: string;
  heading: string;
}

/** One row of `page_heading_options`: a possible H1 for one public page. */
export interface PageHeadingOption extends LivePageHeading {
  id: string;
  organization_id: string;
  /** Why this wording could do better. */
  reason: string | null;
  is_live: boolean;
  went_live_at: string | null;
  created_at: string;
  updated_at: string;
}
