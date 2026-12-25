-- 0118 (almash REQ-130): our mailing address at the foot of every email to people outside the team. The value is typed in Settings
-- or stored by a server job, never kept in this public repository. Empty: the line is left out. It turns no email on or off.
insert into app.setting (key, value, label, section, is_public) values
  ('mail_address', '""', 'Mailing address, on one line, at the foot of every email', 'brand', true)
on conflict (key) do nothing;
update app.schema_marker set version = 118, applied_at = now();
