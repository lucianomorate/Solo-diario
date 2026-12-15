-- Copia de seguridad diaria de Solo Diario.
-- Solo crea un bucket privado y un programador. No modifica clientes, préstamos ni cuotas.
--
-- Antes de ejecutar este script:
-- 1. Desplegar la función "backup-diario" (carpeta supabase/functions/backup-diario)
--    en Supabase > Edge Functions, con "Verify JWT" desactivado.
-- 2. En Edge Functions > Secrets crear BACKUP_TOKEN con un valor largo y aleatorio.
-- 3. Reemplazar CAMBIAR_POR_BACKUP_TOKEN abajo por ese mismo valor.

insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'backup-diario',
  '0 6 * * *',
  $$
  select net.http_post(
    url := 'https://xgzednuzatoyjfeqybym.supabase.co/functions/v1/backup-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-backup-token', 'CAMBIAR_POR_BACKUP_TOKEN'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Para probarlo a mano (opcional): ver las últimas ejecuciones
-- select * from cron.job_run_details order by start_time desc limit 5;
