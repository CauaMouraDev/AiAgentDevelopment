-- handle_new_user só deve rodar como gatilho de auth.users. Remove a execução pela API (/rest/v1/rpc)
-- para anon e authenticated. O Postgres confere EXECUTE só ao criar o gatilho, então o cadastro segue funcionando.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
