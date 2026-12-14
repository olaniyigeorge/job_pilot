```SQL
TRUNCATE TABLE
  public.application_drafts,
  public.applications,
  public.artifacts,
  public.email_signals,
  public.job_observations,
  public.job_status_events,
  public.jobpilot_jobs,
  public.jobpilot_profiles,
  public.jobpilot_runs,
  public.jobs,
  public.match_assessments,
  public.pipeline_runs,
  public.profiles,
  public.run_errors,
  public.sources
RESTART IDENTITY CASCADE;
```