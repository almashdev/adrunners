-- 0192_hub_reads: pages the hub could not show yet are on its list (platform REQ-038). See docs/changes/.
-- every read still runs through the door as the person who asks: their role decides, as on the page itself
insert into app.hub_door_allow (call, name, area, label, path) values
  ('staff_read', 'distributors', 'people', 'Distributors', '/staff/distributors'),
  ('staff_read', 'incidents', 'work', 'Incidents', '/staff/incidents'),
  ('staff_read', 'reviews', 'content', 'Reviews', '/staff/reviews'),
  ('staff_read', 'tips', 'money', 'Tips', '/staff/tips')
on conflict do nothing;

update app.schema_marker set version = 192, applied_at = now();
