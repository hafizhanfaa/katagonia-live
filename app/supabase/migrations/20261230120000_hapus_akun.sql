-- Teks siaran juga tersimpan sementara di `realtime.messages`, yang tidak terhubung ke tabel acara.
-- Pemicu ini membersihkannya setiap kali acara terhapus, termasuk saat akun pemiliknya dihapus.
create function public.clear_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from realtime.messages where topic = 'acara:' || old.code;
  return null;
end $$;
create trigger events_clear_broadcast after delete on public.events
  for each row execute function public.clear_broadcast();

revoke execute on function public.clear_broadcast from public, anon, authenticated;
