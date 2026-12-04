-- OAuth pessoal: apenas a Edge Function acessa tokens e estados.
create table public.autodesk_conexoes (
  usuario_id uuid primary key references public.profiles(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tokens text not null,
  expira_em timestamptz not null
);
create table public.autodesk_estados (
  usuario_id uuid primary key references public.profiles(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  hash text not null unique,
  expira_em timestamptz not null,
  retorno text not null
);
alter table public.autodesk_conexoes enable row level security;
alter table public.autodesk_estados enable row level security;
revoke all on public.autodesk_conexoes, public.autodesk_estados from public, anon, authenticated;
grant all on public.autodesk_conexoes, public.autodesk_estados to service_role;

create table public.autodesk_recursos (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.projetos(id) on delete cascade,
  projeto_externo text not null,
  recurso_externo text not null,
  tipo text not null check (tipo in ('projects','folders','items')),
  nome text not null check (length(nome) between 1 and 1024),
  url text not null check (url ~ '^https://([a-z0-9-]+\.)*autodesk\.com/'),
  unique(projeto_id, projeto_externo, tipo, recurso_externo),
  unique(projeto_id, id)
);
create unique index projeto_disciplinas_projeto_id_id_autodesk on public.projeto_disciplinas(projeto_id,id);
create table public.autodesk_vinculos (
  disciplina_id uuid not null,
  recurso_id uuid not null,
  projeto_id uuid not null,
  primary key(disciplina_id,recurso_id),
  foreign key(projeto_id,disciplina_id) references public.projeto_disciplinas(projeto_id,id) on delete cascade,
  foreign key(projeto_id,recurso_id) references public.autodesk_recursos(projeto_id,id) on delete cascade
);
alter table public.autodesk_recursos enable row level security;
alter table public.autodesk_vinculos enable row level security;
create policy autodesk_recursos_empresa on public.autodesk_recursos to authenticated
using (exists(select 1 from public.projetos p where p.id=projeto_id and p.empresa_id=(select public.get_user_empresa_id())));
create policy autodesk_vinculos_empresa on public.autodesk_vinculos to authenticated
using (exists(select 1 from public.projetos p where p.id=projeto_id and p.empresa_id=(select public.get_user_empresa_id())));
revoke all on public.autodesk_recursos,public.autodesk_vinculos from public,anon,authenticated;
grant select,insert,update(nome,url) on public.autodesk_recursos to authenticated;
grant select,insert,delete on public.autodesk_vinculos to authenticated;

create function public.autodesk_vincular(p_disciplina uuid,p_projeto_externo text,p_recurso text,p_tipo text,p_nome text,p_url text)
returns void language plpgsql security invoker set search_path = '' as $$
declare projeto uuid; recurso uuid;
begin
  select projeto_id into strict projeto from public.projeto_disciplinas where id=p_disciplina;
  insert into public.autodesk_recursos(projeto_id,projeto_externo,recurso_externo,tipo,nome,url)
    values(projeto,p_projeto_externo,p_recurso,p_tipo,p_nome,p_url)
    on conflict(projeto_id,projeto_externo,tipo,recurso_externo) do update set nome=excluded.nome,url=excluded.url
    returning id into recurso;
  insert into public.autodesk_vinculos values(p_disciplina,recurso,projeto) on conflict do nothing;
end $$;
revoke all on function public.autodesk_vincular(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.autodesk_vincular(uuid,text,text,text,text,text) to authenticated;

create function public.autodesk_listar(p_disciplina uuid)
returns table(id uuid,nome text,url text) language sql stable security invoker set search_path='' as $$
  select r.id,r.nome,r.url from public.autodesk_recursos r join public.autodesk_vinculos v on r.id=v.recurso_id
  where v.disciplina_id=p_disciplina order by r.nome,r.id
$$;
create function public.autodesk_desvincular(p_disciplina uuid,p_recurso uuid)
returns void language sql security invoker set search_path='' as $$
  delete from public.autodesk_vinculos where disciplina_id=p_disciplina and recurso_id=p_recurso
$$;
revoke all on function public.autodesk_listar(uuid),public.autodesk_desvincular(uuid,uuid) from public,anon;
grant execute on function public.autodesk_listar(uuid),public.autodesk_desvincular(uuid,uuid) to authenticated;

create index autodesk_conexoes_empresa_idx on public.autodesk_conexoes (empresa_id);
create index autodesk_estados_empresa_idx on public.autodesk_estados (empresa_id);
create index autodesk_vinculos_disciplina_idx on public.autodesk_vinculos (projeto_id, disciplina_id);
create index autodesk_vinculos_recurso_idx on public.autodesk_vinculos (projeto_id, recurso_id);
