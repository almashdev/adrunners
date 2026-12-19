-- REQ-108: a visitor's chat message with no staff reply in 10 minutes opens one To do; a staff reply closes it.
select test.suite('48_reply_watch');
insert into app.chat_conversation (id) values ('00000000-0000-4000-8000-00000000c108');
insert into app.chat_message (conversation_id, sender, body, at) values ('00000000-0000-4000-8000-00000000c108', 'visitor', 'Can you deliver 2000 flyers to Oakville next week?', now() - interval '15 minutes');
select test.eq('the late chat message opens a To do', app.reply_watch(), 1);
select test.eq('a second watch opens none', app.reply_watch(), 0);
insert into app.chat_message (conversation_id, sender, body) values ('00000000-0000-4000-8000-00000000c108', 'staff', 'Yes, we can.');
select test.eq('a staff reply closes it', (select replied_by from app.reply_event where ref = '00000000-0000-4000-8000-00000000c108'), 'person');
select test.eq('the matrix shows the Live chat row', (select x ->> 'label' from jsonb_array_elements(app.reply_channel_matrix()) x where x ->> 'channel' = 'chat'), 'Live chat');
