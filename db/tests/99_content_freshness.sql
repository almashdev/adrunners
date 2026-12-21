select test.suite('content freshness');
insert into app.note_post (slug, title, description, body_md, topic_id, persona_id, status, source, published_at, updated_at)
values ('old-post', 'An old post title', 'An old description that is comfortably longer than forty characters', repeat('old ', 400), 'x', 'desk', 'published', 'seed', now() - interval '300 days', now() - interval '250 days');
update app.note_post set updated_at = now() where slug = 'old-post';
select test.ok('a date edited by hand does not move the date', (select updated_at < now() - interval '249 days' from app.note_post where slug = 'old-post'));
update app.gsc_link set status = 'connected', last_sync_day = null, last_attempt_at = null;
select test.eq('the sync is told the content date of each note', (app.gsc_sync_begin('[]'::jsonb) -> 'content_dates' ->> '/notes/old-post') is not null, true);
update app.note_post set body_md = repeat('new ', 400) where slug = 'old-post';
select test.ok('changed content moves the date', (select updated_at > now() - interval '1 minute' from app.note_post where slug = 'old-post'));
select app.gsc_sync_finish(jsonb_build_object('ok', true, 'property', 'sc-domain:adrunners.ca', 'window_start', '2026-11-01', 'window_end', '2026-11-28', 'totals', '{}'::jsonb,
  'candidates', jsonb_build_array(jsonb_build_object('path', '/notes/old-post', 'reason', 'stale', 'clicks', 9, 'impressions', 30))));
select test.eq('a stale page is queued with its reason', (select reason from app.gsc_rewrite_queue where path = '/notes/old-post'), 'stale');
