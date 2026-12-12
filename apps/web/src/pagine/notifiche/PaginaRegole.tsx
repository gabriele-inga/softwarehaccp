import { CANALI_NOTIFICA, EVENTI_NOTIFICA, type EventoNotifica, type Regola } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFunzione } from '../../api/funzioni.js';
import { queryRegole, useRegole } from '../../api/regole-notifica.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/notifiche');
const RUOLI = ['admin', 'responsabile_haccp', 'dipendente', 'consulente', 'auditor'] as const;
type Ruolo = (typeof RUOLI)[number];

function ModuloRegola({
  tenantId,
  evento,
  sedeId,
  regola,
  predefiniti,
  anticipo,
  inMinuti,
  onFine,
}: {
  tenantId: string;
  evento: EventoNotifica;
  sedeId: string | null;
  regola: Regola | undefined;
  predefiniti: readonly string[];
  anticipo: boolean;
  inMinuti: boolean;
  onFine: () => void;
}) {
  const { t } = useTranslation('regoleNotifica');
  const op = useRegole(tenantId);
  const [ruoli, setRuoli] = useState<string[]>(regola?.ruoli ?? [...predefiniti]);
  const [canali, setCanali] = useState<string[]>(regola?.canali ?? ['in_app']);
  // F-094: il canale push solo se il piano lo include (il server risponde comunque 403).
  const conPush = useFunzione(tenantId, 'notifiche_push') === true;
  const canaliVisibili = CANALI_NOTIFICA.filter(
    (c) => c !== 'push' || conPush || regola?.canali.includes('push'),
  );
  const unita = inMinuti ? 1 : 1440;
  const [giorni, setGiorni] = useState(
    regola?.anticipoMinuti ? String(Math.floor(regola.anticipoMinuti / unita)) : '',
  );
  const [attiva, setAttiva] = useState(regola?.attiva ?? true);
  const alterna = (l: string[], x: string, si: boolean) =>
    si ? [...l, x] : l.filter((y) => y !== x);
  function invia(e: FormEvent) {
    e.preventDefault();
    op.salva.mutate(
      {
        sedeId,
        evento,
        ruoli: ruoli as Regola['ruoli'],
        utenti: regola?.utenti ?? [],
        canali: (canali.length > 0 ? canali : ['in_app']) as Regola['canali'],
        anticipoMinuti: anticipo && giorni ? Math.min(Number(giorni) * unita, 525_600) : null,
        attiva,
      },
      { onSuccess: onFine },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('modificaDi', { evento: t(`eventi.${evento}`) })}
      className="flex flex-col gap-3"
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('ruoli')}</legend>
        {RUOLI.map((r) => (
          <label key={r} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={ruoli.includes(r)}
              onChange={(e) => {
                setRuoli((l) => alterna(l, r, e.target.checked));
              }}
            />
            <span>{t(`ruoliNomi.${r}`)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('canali')}</legend>
        {canaliVisibili.map((c) => (
          <label key={c} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={canali.includes(c)}
              onChange={(e) => {
                setCanali((l) => alterna(l, c, e.target.checked));
              }}
            />
            <span>{t(`canaliNomi.${c}`)}</span>
          </label>
        ))}
      </fieldset>
      {anticipo ? (
        <Campo
          etichetta={inMinuti ? t('anticipoMinuti') : t('anticipo')}
          aiuto={t('aiutoAnticipo')}
          inputMode="numeric"
          value={giorni}
          onChange={(e) => {
            setGiorni(e.target.value.replace(/\D/g, '').slice(0, 3));
          }}
        />
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={attiva}
          onChange={(e) => {
            setAttiva(e.target.checked);
          }}
        />
        <span>{t('attiva')}</span>
      </label>
      {op.salva.error ? <AvvisoErrore errore={op.salva.error} /> : null}
      <InviaModulo
        inCorso={op.salva.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
      <button
        type="button"
        className="min-h-tocco font-medium text-accento underline"
        onClick={onFine}
      >
        {t('annulla')}
      </button>
    </form>
  );
}

/** F-067: regole di notifica per evento, aziendali o della sede corrente (che prevale). */
export function PaginaRegole() {
  const { t } = useTranslation('regoleNotifica');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const regole = useQuery(queryRegole(tenantId));
  const op = useRegole(tenantId);
  const [ambito, setAmbito] = useState<'azienda' | 'sede'>('azienda');
  const [inModifica, setInModifica] = useState<EventoNotifica | null>(null);
  const sedeId = ambito === 'sede' ? (sede?.id ?? null) : null;
  const descrivi = (r: Regola | undefined, predefiniti: readonly string[]) => {
    if (r && !r.attiva) return t('disattivata');
    const ruoli = ((r?.ruoli ?? predefiniti) as readonly Ruolo[])
      .map((x) => t(`ruoliNomi.${x}`))
      .join(', ');
    return ruoli || t('nessunRuolo');
  };
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      <div
        className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-superficie px-4 py-1 shadow-scheda"
        role="radiogroup"
        aria-label={t('ambito')}
      >
        {(['azienda', 'sede'] as const).map((a) => (
          <label key={a} className="flex min-h-tocco items-center gap-2">
            <input
              type="radio"
              name="ambito"
              className="size-5"
              checked={ambito === a}
              disabled={a === 'sede' && !sede}
              onChange={() => {
                setAmbito(a);
                setInModifica(null);
              }}
            />
            <span>
              {a === 'azienda' ? t('tuttaAzienda') : t('soloSede', { nome: sede?.nome ?? '' })}
            </span>
          </label>
        ))}
      </div>
      {regole.error ? <AvvisoErrore errore={regole.error} /> : null}
      <ul className="flex flex-col gap-2">
        {EVENTI_NOTIFICA.map((e) => {
          const r = regole.data?.regole.find((x) => x.evento === e.evento && x.sedeId === sedeId);
          return (
            <li
              key={e.evento}
              className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
            >
              <span className="font-medium">{t(`eventi.${e.evento}`)}</span>
              {inModifica === e.evento ? (
                <ModuloRegola
                  tenantId={tenantId}
                  evento={e.evento}
                  sedeId={sedeId}
                  regola={r}
                  predefiniti={e.predefiniti}
                  anticipo={e.anticipo}
                  inMinuti={'anticipoInMinuti' in e}
                  onFine={() => {
                    setInModifica(null);
                  }}
                />
              ) : (
                <>
                  <span className="text-sm text-neutro-600">
                    {r ? t('regola') : t('predefinita')}:{' '}
                    {!r && 'soloConRegola' in e ? t('soloConRegola') : descrivi(r, e.predefiniti)}
                    {r?.anticipoMinuti
                      ? ` · ${
                          'anticipoInMinuti' in e
                            ? t('anticipoMinutiN', { count: r.anticipoMinuti })
                            : t('anticipoGiorni', { count: Math.floor(r.anticipoMinuti / 1440) })
                        }`
                      : ''}
                  </span>
                  <span className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('modificaDi', { evento: t(`eventi.${e.evento}`) })}
                      onClick={() => {
                        setInModifica(e.evento);
                      }}
                    >
                      {t('modifica')}
                    </button>
                    {r ? (
                      <button
                        type="button"
                        className="min-h-tocco font-medium text-accento underline"
                        onClick={() => {
                          op.elimina.mutate(r.id);
                        }}
                      >
                        {t('ripristina')}
                      </button>
                    ) : null}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {op.elimina.error ? <AvvisoErrore errore={op.elimina.error} /> : null}
    </ContenitorePagina>
  );
}
