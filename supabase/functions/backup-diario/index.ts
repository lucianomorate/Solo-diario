import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'backups';
const RETENCION_DIAS = 90;
const PAGE = 1000;

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

async function leerTodo(tabla: string) {
  const filas: Record<string, unknown>[] = [];
  for (let desde = 0; ; desde += PAGE) {
    const { data, error } = await supabase
      .from(tabla)
      .select('*')
      .order('id')
      .range(desde, desde + PAGE - 1);
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return filas;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-backup-token') !== Deno.env.get('BACKUP_TOKEN')) {
    return new Response('No autorizado', { status: 401 });
  }

  try {
    const clientes = await leerTodo('clientes');
    const prestamos = await leerTodo('prestamos');
    const cuotas = await leerTodo('cuotas');

    const ahora = new Date();
    const fecha = new Date(ahora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
    const contenido = JSON.stringify({
      generado: ahora.toISOString(),
      conteos: { clientes: clientes.length, prestamos: prestamos.length, cuotas: cuotas.length },
      clientes,
      prestamos,
      cuotas,
    });

    const { error: errSubida } = await supabase.storage
      .from(BUCKET)
      .upload(`${fecha}.json`, new Blob([contenido], { type: 'application/json' }), { upsert: true });
    if (errSubida) throw new Error(`subida: ${errSubida.message}`);

    const { data: archivos, error: errLista } = await supabase.storage
      .from(BUCKET)
      .list('', { limit: 1000, sortBy: { column: 'name', order: 'desc' } });
    if (errLista) throw new Error(`listado: ${errLista.message}`);

    const viejos = (archivos ?? []).map((a) => a.name).slice(RETENCION_DIAS);
    if (viejos.length > 0) {
      const { error: errBorrado } = await supabase.storage.from(BUCKET).remove(viejos);
      if (errBorrado) throw new Error(`borrado: ${errBorrado.message}`);
    }

    return Response.json({ ok: true, archivo: `${fecha}.json`, conteos: { clientes: clientes.length, prestamos: prestamos.length, cuotas: cuotas.length }, borrados: viejos.length });
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
});
