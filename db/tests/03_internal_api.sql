-- The hub's read models keep their documented columns (internal API v1).
select test.suite('03_internal_api');
create function pg_temp.cols(v text) returns text language sql as $$
  select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'internal_api' and table_name = v $$;
select test.eq('todos', pg_temp.cols('todos'), 'id,kind,title,detail,priority,due_at,role,assignee_staff_id,status,url,opened_at,closed_at');
select test.eq('alerts', pg_temp.cols('alerts'), 'id,severity,title,detail,role,url,raised_at,cleared_at');
select test.eq('activity', pg_temp.cols('activity'), 'id,at,actor_staff_id,actor_label,verb,object_kind,object_id,summary,url');
select test.eq('leads', pg_temp.cols('leads'), 'id,created_at,status,source,name,has_email,has_phone,assignee_staff_id,last_contact_at,next_step,value_cents,currency,customer_id,url,message,heat');
select test.eq('orders', pg_temp.cols('orders'), 'id,kind,number,status,status_group,placed_at,starts_at,ends_at,customer_id,customer_name,total_cents,paid_cents,balance_cents,currency,assignee_staff_id,url,message');
select test.eq('staff', pg_temp.cols('staff'), 'staff_id,role,functions,last_active_at,open_todos,on_shift');
select test.eq('customers', pg_temp.cols('customers'), 'id,kind,name,email,email_verified,phone,phone_verified,updated_at,deleted,since,orders_count,lifetime_cents,currency,last_order_at,open_orders,consent,flags,url');
select test.throws('an unknown list is refused', $$select app.internal_list('setting', 10, 0)$$, 'Unknown list');
select test.eq('a list is capped at 200 rows a page', (app.internal_list('orders', 9999, 0) ->> 'limit')::int, 200);
