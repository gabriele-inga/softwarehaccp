/**
 * F-228: riesame periodico del piano HACCP aziendale demo. La consulente (Anna Rossi) imposta la
 * scadenza e registra il riesame di circa 11 mesi fa sulla versione approvata del piano e sul
 * manuale in vigore; Giulia lo conferma con la firma. Intervallo e preavviso sono valori
 * dimostrativi (non indicazioni normative): il prossimo riesame cade tra poco più di un mese ed
 * è quindi "in scadenza".
 */
import { PASSWORD_DEMO, type ContestoDemo } from './base.js';

const giorno = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export async function seminaRiesame(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const piani = (
    await api.chiama<{ piani: { id: string; sedeId: string | null }[] }>(
      'GET',
      `${t}/piani`,
      undefined,
      rossi,
    )
  ).corpo.piani;
  const piano = piani.find((p) => p.sedeId === null) ?? piani[0];
  if (!piano) return;
  const base = `${t}/piani/${piano.id}`;

  // ESEMPIO – valore dimostrativo: riesame annuale con avviso 60 giorni prima.
  await api.chiama(
    'PATCH',
    `${base}/riesame/configurazione`,
    { intervallo: { ogni: 12, unita: 'mesi' }, preavvisoGiorni: 60 },
    rossi,
  );
  const registro = (
    await api.chiama<{
      versioniPiano: { id: string; stato: string }[];
      manuali: { versioneId: string; inVigore: boolean }[];
    }>('GET', `${base}/riesame`, undefined, rossi)
  ).corpo;
  const riesame = await api.chiama<{ id: string }>(
    'POST',
    `${base}/riesami`,
    {
      eseguitoIl: giorno(-330),
      esito: 'nessuna_modifica',
      eseguitoDaTesto: 'Giulia Verdi (responsabile HACCP) e Anna Rossi (consulente)',
      note: 'Riesame dimostrativo: piano e manuale riletti, nessuna variazione di attività nel periodo.',
      pianoVersioneId: registro.versioniPiano.find((v) => v.stato === 'approvata')?.id ?? null,
      manualeVersioneId: registro.manuali.find((m) => m.inVigore)?.versioneId ?? null,
    },
    rossi,
  );
  const firma = await api.chiama<{ id: string }>(
    'POST',
    `${t}/firme`,
    {
      entitaTipo: 'riesame_piano',
      entitaId: riesame.corpo.id,
      azione: 'conferma',
      password: PASSWORD_DEMO,
    },
    giulia,
  );
  await api.chiama(
    'POST',
    `${t}/riesami/${riesame.corpo.id}/conferma`,
    { firmaId: firma.corpo.id },
    giulia,
  );
}
