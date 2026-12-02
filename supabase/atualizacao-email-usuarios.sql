-- Camomila Uniformes · e-mail pessoal de cada usuário (para recuperar o PIN)
-- Pode rodar mais de uma vez sem problema.

alter table public.malharia_invites add column if not exists recovery_email text;

-- Ao criar o acesso, o e-mail cadastrado pelo administrador vai junto para o usuário.
create or replace function public.malharia_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ws text := coalesce(new.raw_user_meta_data->>'workspace', '');
  un text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  fn text := coalesce(new.raw_user_meta_data->>'full_name', un);
  inv record;
begin
  if ws <> 'camomila' or un = '' then
    raise exception 'Acesso não liberado para este app.';
  end if;
  if not exists (select 1 from malharia_members where workspace = ws) then
    insert into malharia_members (user_id, workspace, username, full_name, role) values (new.id, ws, un, fn, 'admin');
    return new;
  end if;
  select * into inv from malharia_invites where workspace = ws and username = un;
  if not found then
    raise exception 'Nome de usuário não liberado pelo administrador.';
  end if;
  insert into malharia_members (user_id, workspace, username, full_name, role, recovery_email)
    values (new.id, ws, un, coalesce(inv.full_name, fn), 'funcionario', nullif(lower(trim(coalesce(inv.recovery_email, ''))), ''));
  delete from malharia_invites where workspace = ws and username = un;
  return new;
end;
$$;

-- O administrador pode cadastrar/trocar o e-mail de qualquer pessoa do espaço.
create or replace function public.malharia_admin_set_email(p_user uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare ws text;
begin
  select workspace into ws from malharia_members where user_id = p_user;
  if ws is null or not malharia_is_admin(ws) then
    raise exception 'Só o administrador pode mudar o e-mail de outra pessoa.';
  end if;
  update malharia_members set recovery_email = nullif(lower(trim(p_email)), '') where user_id = p_user;
end;
$$;
grant execute on function public.malharia_admin_set_email(uuid, text) to authenticated;
