-- A flag representa o vínculo direto, independente dos vínculos por disciplina.
alter table public.autodesk_recursos
  add column vinculado_ao_projeto boolean not null default false;

grant update (vinculado_ao_projeto) on public.autodesk_recursos to authenticated;

create function public.autodesk_vincular_projeto(
  p_projeto uuid,
  p_projeto_externo text,
  p_recurso text,
  p_tipo text,
  p_nome text,
  p_url text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.autodesk_recursos (
    projeto_id, projeto_externo, recurso_externo, tipo, nome, url, vinculado_ao_projeto
  )
  values (p_projeto, p_projeto_externo, p_recurso, p_tipo, p_nome, p_url, true)
  on conflict (projeto_id, projeto_externo, tipo, recurso_externo)
  do update set nome = excluded.nome, url = excluded.url, vinculado_ao_projeto = true;
$$;

revoke all on function public.autodesk_vincular_projeto(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.autodesk_vincular_projeto(uuid,text,text,text,text,text) to authenticated;
