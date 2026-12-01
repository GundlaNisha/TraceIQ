export interface PRReviewCodeSuggestion {
  title: string;
  file_path: string;
  line_number: number | null;
  rationale: string;
  language: string;
  suggested_code: string;
}

export interface PRReview {
  id: string;
  user_id: string;
  repository_id: string;
  requirement_id: string | null;
  requirement_title?: string | null;
  requirement_jira_issue_key?: string | null;
  requirement_jira_issue_url?: string | null;
  requirement_jira_status?: string | null;
  requirement_version_number?: number | null;
  pr_number: number;
  pr_title: string;
  pr_html_url: string;
  status: "queued" | "running" | "completed" | "failed";
  summary: string | null;
  code_suggestions: Array<PRReviewCodeSuggestion | string>;
  created_at: string;
  repository_name?: string | null;
  workspace_name?: string | null;
  workspace_id?: string | null;
}

export interface PRReviewFinding {
  id: string;
  pr_review_id: string;
  file_path: string;
  line_number: number | null;
  severity: "high" | "medium" | "low";
  message: string;
  requirement_gap: string | null;
}

export interface PRFileDiff {
  id: string;
  pr_review_id: string;
  file_path: string;
  patch: string;
  additions: number;
  deletions: number;
}

export interface PRReviewCreate {
  repository_id: string;
  pr_number: number;
  pr_title: string;
  pr_html_url: string;
  requirement_id?: string;
}

