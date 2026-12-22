import { schemaPunto, type CampoModello, type PuntoControllo } from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import {
  chiaviQuery,
  queryContesto,
  queryLocali,
  queryModello,
  queryPunto,
} from '../../api/query.js';
import { queryGravita } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { AvvisoOk } from '../accesso/comune.js';
import {
  frequenzaDaStato,
  limitiDaStato,
  statoFrequenza,
  statoLimiti,
  type StatoFrequenza,
  type StatoLimite,
} from './modulo-punto.js';
import { StatoPunto } from './StatoPunto.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId');

function Selezione({
  etichetta,
  children,
  ...resto
}: { etichetta: string; children: ReactNode } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <select id={id} className={classiControllo()} {...resto}>
        {children}
      </select>
    </div>
  );
}

function Spunta({
  etichetta,
  ...resto
}: { etichetta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-h-tocco items-center gap-3">
      <input type="checkbox" className="size-5" {...resto} />
      <span>{etichetta}</span>
    </label>
  );
}

function Modulo({
  tenantId,
  punto,
  campi,
  modificabile,
}: {
  tenantId: string;
  punto: PuntoControllo;
  campi: CampoModello[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('punti');
  const queryClient = useQueryClient();
  const locali = useQuery(queryLocali(tenantId, punto.sedeId));
  const [nome, setNome] = useState(punto.nome);
  const [localeId, setLocaleId] = useState(punto.localeId ?? '');
  const [limiti, setLimiti] = useState<Record<string, StatoLimite>>(() =>
    statoLimiti(campi, punto.limiti),
  );
  const [frequenza, setFrequenza] = useState<StatoFrequenza>(() => statoFrequenza(punto.frequenza));
  const [azioni, setAzioni] = useState(punto.azioniCorrettive.join('\n'));
  const [apreNc, setApreNc] = useState(punto.apreNcAuto);
  // F-221: obbligo di indicare lo strumento di misura usato.
  const { t: tStrumenti } = useTranslation('strumenti');
  const [conStrumento, setConStrumento] = useState(punto.strumentoObbligatorio ?? false);
  const [gravitaId, setGravitaId] = useState(punto.gravitaNcId ?? '');
  const gravita = useQuery(queryGravita(tenantId));
  const [attivo, setAttivo] = useState(punto.attivo);
  const [errori, setErrori] = useState<Record<string, string>>({});

  const salva = useMutation({
    mutationFn: (dati: object) =>
      api.patch(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(punto.sedeId)}/punti-controllo/${encodeURIComponent(punto.id)}`,
        dati,
        schemaPunto,
      ),
    onSuccess: async (dopo) => {
      queryClient.setQueryData([...chiaviQuery.punti(tenantId, punto.sedeId), punto.id], dopo);
      await queryClient.invalidateQueries({
        queryKey: chiaviQuery.punti(tenantId, punto.sedeId),
        exact: true,
      });
    },
  });

  const limite = (chiave: string, modifica: Partial<StatoLimite>) => {
    setLimiti((l) => ({ ...l, [chiave]: { ...(l[chiave] as StatoLimite), ...modifica } }));
  };

  // F-403 (B-09): «Confermo questi valori» salva il modulo e toglie il segno di esempio.
  const [confermati, setConfermati] = useState(false);

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    salvaModulo(false);
  }

  function salvaModulo(conferma: boolean) {
    const l = limitiDaStato(campi, limiti);
    const f = frequenzaDaStato(frequenza);
    const nuoviErrori = { ...l.errori, ...('errore' in f ? { frequenza: f.errore } : {}) };
    setErrori(nuoviErrori);
    if (Object.keys(nuoviErrori).length > 0 || 'errore' in f) return;
    // Limiti e frequenza solo se cambiati: inviarli significa "definiti ora" (non più di esempio).
    const cambiati = {
      ...(JSON.stringify(l.limiti) === JSON.stringify(punto.limiti) ? {} : { limiti: l.limiti }),
      ...(JSON.stringify(f.frequenza) === JSON.stringify(punto.frequenza)
        ? {}
        : { frequenza: f.frequenza }),
    };
    salva.mutate(
      {
        nome,
        localeId: localeId || null,
        azioniCorrettive: azioni
          .split('\n')
          .map((a) => a.trim())
          .filter(Boolean),
        apreNcAuto: apreNc,
        gravitaNcId: gravitaId || null,
        strumentoObbligatorio: conStrumento,
        attivo,
        ...cambiati,
        ...(conferma ? { valoriEsempio: false } : {}),
      },
      {
        onSuccess: () => {
          setConfermati(conferma);
        },
      },
    );
  }

  const unita = (c: CampoModello) => (c.tipo === 'numero' && c.unita ? ` (${c.unita})` : '');
  const campiConLimite = campi.filter((c) =>
    ['numero', 'si_no', 'scelta_singola', 'scelta_multipla'].includes(c.tipo),
  );
  const off = !modificabile;

  return (
    <form noValidate aria-label={punto.nome} onSubmit={invia} className="flex flex-col gap-4">
      {salva.isSuccess ? <AvvisoOk>{confermati ? t('confermati') : t('salvato')}</AvvisoOk> : null}
      {punto.valoriEsempio && modificabile ? (
        <Scheda className="gap-3 border-l-4 border-tono-attenzione">
          <h2 className="text-titolo-sezione">{t('confermaTitolo')}</h2>
          <p className="text-sm text-neutro-600">{t('confermaTesto')}</p>
          <Pulsante
            type="button"
            variante="secondario"
            className="md:self-start"
            disabled={salva.isPending}
            onClick={() => {
              salvaModulo(true);
            }}
          >
            {t('conferma')}
          </Pulsante>
        </Scheda>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Scheda className="gap-5">
          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Campo
              etichetta={t('nome')}
              name="nome"
              value={nome}
              disabled={off}
              onChange={(e) => {
                setNome(e.currentTarget.value);
              }}
            />
            <Selezione
              etichetta={t('locale')}
              value={localeId}
              disabled={off}
              onChange={(e) => {
                setLocaleId(e.currentTarget.value);
              }}
            >
              <option value="">{t('nessunLocale')}</option>
              {locali.data?.locali.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </Selezione>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-titolo-sezione">{t('limiti')}</legend>
            <p className="text-sm text-neutro-600">{t('aiutoLimiti')}</p>
            {campiConLimite.map((c) => {
              const s = limiti[c.chiave] as StatoLimite;
              if (c.tipo === 'numero') {
                return (
                  <div key={c.chiave} className="grid grid-cols-2 gap-3">
                    <Campo
                      etichetta={t('minimo', { campo: c.etichetta, unita: unita(c) })}
                      inputMode="decimal"
                      value={s.min}
                      disabled={off}
                      errori={
                        errori[c.chiave] ? [t(errori[c.chiave] as 'numeroNonValido')] : undefined
                      }
                      onChange={(e) => {
                        limite(c.chiave, { min: e.currentTarget.value });
                      }}
                    />
                    <Campo
                      etichetta={t('massimo', { campo: c.etichetta, unita: unita(c) })}
                      inputMode="decimal"
                      value={s.max}
                      disabled={off}
                      onChange={(e) => {
                        limite(c.chiave, { max: e.currentTarget.value });
                      }}
                    />
                  </div>
                );
              }
              if (c.tipo === 'si_no') {
                return (
                  <Selezione
                    key={c.chiave}
                    etichetta={t('atteso', { campo: c.etichetta })}
                    value={s.atteso}
                    disabled={off}
                    onChange={(e) => {
                      limite(c.chiave, { atteso: e.currentTarget.value as StatoLimite['atteso'] });
                    }}
                  >
                    <option value="">{t('nessunLimite')}</option>
                    <option value="si">{t('si')}</option>
                    <option value="no">{t('no')}</option>
                  </Selezione>
                );
              }
              if (c.tipo !== 'scelta_singola' && c.tipo !== 'scelta_multipla') return null;
              return (
                <fieldset key={c.chiave} className="flex flex-col">
                  <legend className="font-medium">{t('ammessi', { campo: c.etichetta })}</legend>
                  {c.opzioni.map((o) => (
                    <Spunta
                      key={o}
                      etichetta={o}
                      checked={s.ammessi.includes(o)}
                      disabled={off}
                      onChange={(e) => {
                        const scelto = e.currentTarget.checked;
                        limite(c.chiave, {
                          ammessi: scelto ? [...s.ammessi, o] : s.ammessi.filter((x) => x !== o),
                        });
                      }}
                    />
                  ))}
                </fieldset>
              );
            })}
          </fieldset>
        </Scheda>

        <div className="flex flex-col gap-4">
          <Scheda>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-titolo-sezione">{t('frequenza')}</legend>
              <Selezione
                etichetta={t('tipoFrequenza')}
                value={frequenza.tipo}
                disabled={off}
                onChange={(e) => {
                  setFrequenza({
                    ...frequenza,
                    tipo: e.currentTarget.value as StatoFrequenza['tipo'],
                  });
                }}
              >
                <option value="">{t('nonDefinita')}</option>
                <option value="a_evento">{t('aEvento')}</option>
                <option value="ricorrente">{t('ricorrente')}</option>
              </Selezione>
              {frequenza.tipo === 'ricorrente' ? (
                <>
                  <Selezione
                    etichetta={t('periodo')}
                    value={frequenza.periodo}
                    disabled={off}
                    onChange={(e) => {
                      setFrequenza({
                        ...frequenza,
                        periodo: e.currentTarget.value as StatoFrequenza['periodo'],
                      });
                    }}
                  >
                    <option value="giornaliera">{t('giornaliera')}</option>
                    <option value="settimanale">{t('settimanale')}</option>
                    <option value="mensile">{t('mensile')}</option>
                  </Selezione>
                  {frequenza.periodo === 'settimanale' ? (
                    <fieldset className="flex flex-wrap gap-x-4">
                      <legend className="font-medium">{t('giorniSettimana')}</legend>
                      {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                        <Spunta
                          key={g}
                          etichetta={t(`giorno.${String(g)}` as 'giorno.1')}
                          checked={frequenza.giorniSettimana.includes(g)}
                          disabled={off}
                          onChange={(e) => {
                            const s = e.currentTarget.checked;
                            setFrequenza({
                              ...frequenza,
                              giorniSettimana: s
                                ? [...frequenza.giorniSettimana, g]
                                : frequenza.giorniSettimana.filter((x) => x !== g),
                            });
                          }}
                        />
                      ))}
                    </fieldset>
                  ) : null}
                  {frequenza.periodo === 'mensile' ? (
                    <Campo
                      etichetta={t('giorniMese')}
                      inputMode="numeric"
                      value={frequenza.giorniMese}
                      disabled={off}
                      onChange={(e) => {
                        setFrequenza({ ...frequenza, giorniMese: e.currentTarget.value });
                      }}
                    />
                  ) : null}
                  <Campo
                    etichetta={t('orari')}
                    value={frequenza.orari}
                    disabled={off}
                    onChange={(e) => {
                      setFrequenza({ ...frequenza, orari: e.currentTarget.value });
                    }}
                  />
                  <Campo
                    etichetta={t('finestra')}
                    inputMode="numeric"
                    value={frequenza.finestraMinuti}
                    disabled={off}
                    onChange={(e) => {
                      setFrequenza({ ...frequenza, finestraMinuti: e.currentTarget.value });
                    }}
                  />
                </>
              ) : null}
              {errori['frequenza'] ? (
                <p role="alert" className="text-sm text-tono-critico">
                  {t(errori['frequenza'] as 'orariNonValidi')}
                </p>
              ) : null}
            </fieldset>
          </Scheda>
          <Scheda>
            <h2 className="text-titolo-sezione">{t('comportamento')}</h2>
            <div className="flex flex-col gap-1">
              <label htmlFor="azioni-correttive" className="font-medium md:text-sm">
                {t('azioni')}
              </label>
              <AreaTesto
                id="azioni-correttive"
                rows={3}
                value={azioni}
                disabled={off}
                onChange={(e) => {
                  setAzioni(e.currentTarget.value);
                }}
              />
            </div>
            <Spunta
              etichetta={t('apreNc')}
              checked={apreNc}
              disabled={off}
              onChange={(e) => {
                setApreNc(e.currentTarget.checked);
              }}
            />
            {apreNc && gravita.data ? (
              <Selezione
                etichetta={t('gravitaNc')}
                value={gravitaId}
                disabled={off}
                onChange={(e) => {
                  setGravitaId(e.currentTarget.value);
                }}
              >
                <option value="">{t('gravitaNessuna')}</option>
                {gravita.data.gravita.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </Selezione>
            ) : null}
            <Spunta
              etichetta={tStrumenti('obbligatorioPunto')}
              checked={conStrumento}
              disabled={off}
              onChange={(e) => {
                setConStrumento(e.currentTarget.checked);
              }}
            />
            <Spunta
              etichetta={t('attivo')}
              checked={attivo}
              disabled={off}
              onChange={(e) => {
                setAttivo(e.currentTarget.checked);
              }}
            />
          </Scheda>
        </div>
      </div>
      {modificabile ? (
        <Pulsante
          type="submit"
          className="md:min-w-40 md:self-end"
          disabled={salva.isPending}
          aria-busy={salva.isPending}
        >
          {salva.isPending ? t('inCorso') : t('salva')}
        </Pulsante>
      ) : null}
    </form>
  );
}

/**
 * F-137: configurazione di un punto di controllo (solo `config_registri: gestione` modifica).
 * F-270: limiti a sinistra, frequenza e comportamento a destra.
 */
export function PaginaPunto() {
  const { t } = useTranslation('punti');
  const { tenantId, sedeId, puntoId } = rotta.useParams();
  const punto = useQuery(queryPunto(tenantId, sedeId, puntoId));
  const modello = useQuery({
    ...queryModello(tenantId, punto.data?.modelloId ?? ''),
    enabled: Boolean(punto.data),
  });
  const contesto = useQuery(queryContesto(tenantId));
  const errore = punto.error ?? modello.error;

  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={punto.data?.nome ?? t('titolo')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={
              <Link to="/t/$tenantId/impostazioni/punti-controllo" params={{ tenantId }} />
            }
          />
        }
        accessori={punto.data ? <StatoPunto punto={punto.data} /> : null}
      />
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <Avviso tono="attenzione">{t('avviso')}</Avviso>
      {punto.data && modello.data && contesto.data ? (
        <Modulo
          key={punto.data.id}
          tenantId={tenantId}
          punto={punto.data}
          campi={modello.data.campi}
          modificabile={contesto.data.permessi.config_registri.livello === 'gestione'}
        />
      ) : null}
    </ContenitorePagina>
  );
}
