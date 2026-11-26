-- Expert reviewers (docs/departments/marketing.md §7 item 5): in a regulated
-- business (profile.regulated = true) public content goes out only after a team
-- member marked expert reviewer signs off (content_items.reviewed_by).
alter table team_members add column if not exists expert_reviewer boolean not null default false;
