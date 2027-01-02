-- An amount as a person types it (0187, almash REQ-120)
select test.suite('99_amount_comma');
select test.eq('"' || t || '" is ' || w, app._amount_text(t), w) from (values ('12,50', '12.50'), ('12,5', '12.5'), ('$12,50', '12.50'), ('12,50 $', '12.50'), ('12.50', '12.50'), ('1,250', '1250'),
  ('$1,250', '1250'), ('$1,250.00', '1250.00'), ('1 250,00', '1250.00'), ('12,345,678', '12345678'), ('1250', '1250'), ('-12,50', '-12.50'), ('abc', 'abc'),
  ('1.250,50', '1250.50'), ('1.234.567,89', '1234567.89'), ('0,005', '0.005'), (',50', '.50'), ('-1,250', '-1250'), ('1,2345', '1.2345')) v (t, w);
select test.eq('nothing typed is nothing', app._amount_text(null), '');
select test.eq('no function takes the commas out of an amount by itself', (select coalesce(string_agg(p.proname, ', ' order by 1), '') from pg_proc p
  where p.pronamespace = 'app'::regnamespace and position('''[$,' in p.prosrc) > 0), '');
select test.eq('every place that reads one asks it', (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p
  where p.pronamespace = 'app'::regnamespace and p.proname <> '_amount_text' and position('app._amount_text(' in p.prosrc) > 0), 'etransfer_sent, gift_begin, invoice_save, outcome_set, payment_fix, side_manual, side_refund_ask');
select test.ok('only the database itself calls it', not has_function_privilege('anon', 'app._amount_text(text)', 'execute') and not has_function_privilege('service_role', 'app._amount_text(text)', 'execute'));
