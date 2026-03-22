-- RPC function called from frontend useSwipe hook to atomically increment swipe count
create or replace function public.increment_swipe_count(uid uuid)
returns void
language plpgsql
security definer
as $$
begin
  update public.profiles
  set swipe_count = swipe_count + 1,
      updated_at = now()
  where user_id = uid;
end;
$$;
