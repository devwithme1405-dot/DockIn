-- 0041 · Photos and voice messages in chats.
--
-- They live where chat documents live: a private bucket that only the people of
-- that chat can open. Until this is run, sending one says it is not switched on.
--
-- Run once in the Supabase SQL editor. Safe to run again.

update storage.buckets
   set allowed_mime_types = (
     select array_agg(distinct t) from unnest(coalesce(allowed_mime_types, '{}') || array['image/jpeg', 'image/webp', 'image/png', 'audio/mp4', 'audio/webm']) t
   )
 where id = 'chat-files';
