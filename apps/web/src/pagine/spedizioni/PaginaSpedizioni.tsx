import { dataLocale, type DatiSpedizione, type Spedizione } from '@haccp/shared';
import {
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLottiUtilizzabili } from '../../api/lotti-produzione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import {
  queryClientiSpedizioni,
  querySpedizioni,
  urlCsvSpedizioni,
  useSpedizioni,
  type FiltriElencoSpedizioni,
} from '../../api/spedizioni.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { CampoSelezione, dataIt, ErroreSpedizione, num, numero } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/spedizioni');

interface RigaLotto {
  lottoProduzioneId: string;
  quantita: string;
}
const rigaVuota = (): RigaLotto => ({ lottoProduzioneId: '', quantita: '' });

function NuovaSpedizione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('spedizioni');
  const clienti = useQuery(queryClientiSpedizioni(tenantId));
  const lotti = useQuery(queryLottiUtilizzabili(tenantId, sedeId));
  const { crea } = useSpedizioni(tenantId, sedeId);
  const [clienteId, setClienteId] = useState('');
  const [speditaIl, setSpeditaIl] = useState(() => dataLocale(new Date()));
  const [documento, setDocumento] = useState('');
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaLotto[]>([rigaVuota()]);
  const cambiaRiga = (i: number, v: Partial<RigaLotto>) => {
    setRighe((r) => r.map((x, j) => (j === i ? { ...x, ...v } : x)));
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    const scelte: DatiSpedizione['righe'] = righe
      .filter((r) => r.lottoProduzioneId && numero(r.quantita))
      .map((r) => ({ lottoProduzioneId: r.lottoProduzioneId, quantita: numero(r.quantita) ?? 0 }));
    if (!clienteId || scelte.length === 0) return;
    crea.mutate(
      { clienteId, speditaIl, documento, note, righe: scelte },
      {
        onSuccess: () => {
          setDocumento('');
          setNote('');
          setRighe([rigaVuota()]);
        },
      },
    );
  }

  const disponibili = lotti.data?.produzioni ?? [];
  return (
    <Scheda>
      <form
        noValidate
        onSubmit={invia}
        className="flex flex-col gap-3"
        aria-labelledby="titolo-nuova-spedizione"
      >
        <h2 id="titolo-nuova-spedizione" className="text-titolo-sezione">
          {t('nuova')}
        </h2>
        {crea.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
        {clienti.isSuccess && clienti.data.clienti.length === 0 ? (
          <p>{t('nessunCliente')}</p>
        ) : null}
        <CampoSelezione etichetta={t('cliente')} value={clienteId} onChange={setClienteId}>
          <option value="">{t('scegliCliente')}</option>
          {clienti.data?.clienti.map((c) => (
            <option key={c.id} value={c.id}>
              {c.citta ? `${c.ragioneSociale} (${c.citta})` : c.ragioneSociale}
            </option>
          ))}
        </CampoSelezione>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etichetta={t('speditaIl')}
            type="date"
            value={speditaIl}
            onChange={(e) => {
              setSpeditaIl(e.target.value);
            }}
          />
          <Campo
            etichetta={t('documento')}
            aiuto={t('aiutoDocumento')}
            value={documento}
            onChange={(e) => {
              setDocumento(e.target.value);
            }}
          />
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 font-medium">{t('righe')}</legend>
          <p className="text-sm text-neutro-600">{t('spiegazioneRighe')}</p>
          {lotti.isSuccess && disponibili.length === 0 ? <p>{t('nessunLotto')}</p> : null}
          {righe.map((r, i) => {
            const scelto = disponibili.find((l) => l.id === r.lottoProduzioneId);
            return (
              <div
                key={i}
                className="flex flex-col gap-2 rounded-md border border-bordo p-3"
                data-testid="riga-spedizione"
              >
                <CampoSelezione
                  etichetta={t('lotto', { n: i + 1 })}
                  value={r.lottoProduzioneId}
                  onChange={(v) => {
                    cambiaRiga(i, { lottoProduzioneId: v });
                  }}
                >
                  <option value="">{t('scegliLotto')}</option>
                  {disponibili.map((l) => (
                    <option key={l.id} value={l.id}>
                      {t('opzioneLotto', {
                        prodotto: l.prodotto,
                        codice: l.codice,
                        residuo: num(l.residuo),
                        unita: l.unita,
                      })}
                    </option>
                  ))}
                </CampoSelezione>
                <div className="flex items-end gap-2">
                  <Campo
                    className="flex-1"
                    etichetta={scelto ? `${t('quantita')} (${scelto.unita})` : t('quantita')}
                    inputMode="decimal"
                    value={r.quantita}
                    onChange={(e) => {
                      cambiaRiga(i, { quantita: e.target.value.replace(/[^\d,.]/g, '') });
                    }}
                  />
                  {righe.length > 1 ? (
                    <Pulsante
                      type="button"
                      variante="fantasma"
                      onClick={() => {
                        setRighe((x) => x.filter((_, j) => j !== i));
                      }}
                    >
                      {t('togli')}
                    </Pulsante>
                  ) : null}
                </div>
              </div>
            );
          })}
          <button
            type="button"
            className="min-h-tocco self-start font-medium text-accento underline"
            onClick={() => {
              setRighe((x) => [...x, rigaVuota()]);
            }}
          >
            {t('altroLotto')}
          </button>
        </fieldset>
        <Campo
          etichetta={t('note')}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        {crea.error ? <ErroreSpedizione errore={crea.error} /> : null}
        <InviaModulo inCorso={crea.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
      </form>
    </Scheda>
  );
}

function RigaSpedizione({
  tenantId,
  sedeId,
  spedizione,
  approva,
}: {
  tenantId: string;
  sedeId: string;
  spedizione: Spedizione;
  approva: boolean;
}) {
  const { t } = useTranslation('spedizioni');
  const { elimina } = useSpedizioni(tenantId, sedeId);
  const s = spedizione;
  return (
    <li className="flex flex-col gap-1 px-4 py-3" data-testid="spedizione">
      <span className="font-medium">
        {t('intestazione', { data: dataIt(s.speditaIl), cliente: s.cliente })}
      </span>
      {s.citta || s.documento ? (
        <span className="text-sm text-neutro-600">
          {[s.citta, s.documento ? t('documentoRiga', { documento: s.documento }) : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
      ) : null}
      <ul className="flex flex-col gap-0.5 text-sm">
        {s.righe.map((r) => (
          <li key={r.lottoProduzioneId}>
            {t('riga', {
              prodotto: r.prodotto,
              codice: r.codice,
              quantita: num(r.quantita),
              unita: r.unita,
            })}
          </li>
        ))}
      </ul>
      {s.note ? <p className="text-sm">{s.note}</p> : null}
      <span className="text-sm text-neutro-600">{t('operatore', { nome: s.operatore })}</span>
      {approva ? (
        <Pulsante
          type="button"
          variante="critico"
          className="self-start"
          disabled={elimina.isPending}
          onClick={() => {
            if (
              window.confirm(
                t('confermaElimina', { data: dataIt(s.speditaIl), cliente: s.cliente }),
              )
            )
              elimina.mutate(s.id);
          }}
        >
          {t('elimina')}
        </Pulsante>
      ) : null}
      {elimina.error ? <ErroreSpedizione errore={elimina.error} /> : null}
    </li>
  );
}

/** F-205: spedizioni della sede ai clienti, con i lotti di produzione spediti. */
export function PaginaSpedizioni() {
  const { t } = useTranslation('spedizioni');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const clienti = useQuery(queryClientiSpedizioni(tenantId, { tutti: true }));
  const [filtri, setFiltri] = useState<FiltriElencoSpedizioni>({});
  const attivi: FiltriElencoSpedizioni = {
    cerca: filtri.cerca?.trim() || undefined,
    clienteId: filtri.clienteId || undefined,
    dal: filtri.dal || undefined,
    al: filtri.al || undefined,
  };
  const elenco = useQuery({
    ...querySpedizioni(tenantId, sede?.id ?? '', attivi),
    enabled: sede !== undefined,
  });
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.spedizioni.livello ?? 'nessuno');
  const approva = permessi?.spedizioni.approvazione ?? false;
  const filtrato = Object.values(attivi).some(Boolean);
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      {permessi && permessi.anagrafica.livello !== 'nessuno' ? (
        <Link
          to="/t/$tenantId/spedizioni/clienti"
          params={{ tenantId }}
          className="flex min-h-tocco items-center self-start font-medium text-accento underline"
        >
          {t('vaiClienti')}
        </Link>
      ) : null}
      {scrive && sede ? <NuovaSpedizione tenantId={tenantId} sedeId={sede.id} /> : null}
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4">
          <IntestazioneScheda titolo={t('titolo')} />
          <Campo
            etichetta={t('cerca')}
            type="search"
            value={filtri.cerca ?? ''}
            onChange={(e) => {
              setFiltri((f) => ({ ...f, cerca: e.target.value }));
            }}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoSelezione
              etichetta={t('filtroCliente')}
              value={filtri.clienteId ?? ''}
              onChange={(v) => {
                setFiltri((f) => ({ ...f, clienteId: v }));
              }}
            >
              <option value="">{t('tuttiClienti')}</option>
              {clienti.data?.clienti.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ragioneSociale}
                </option>
              ))}
            </CampoSelezione>
            <Campo
              etichetta={t('dal')}
              type="date"
              value={filtri.dal ?? ''}
              onChange={(e) => {
                setFiltri((f) => ({ ...f, dal: e.target.value }));
              }}
            />
            <Campo
              etichetta={t('al')}
              type="date"
              value={filtri.al ?? ''}
              onChange={(e) => {
                setFiltri((f) => ({ ...f, al: e.target.value }));
              }}
            />
          </div>
          {sede ? (
            <ApriFile
              sorgente={sorgenteUrl(t('nomeCsv'), urlCsvSpedizioni(tenantId, sede.id, attivi))}
              className="flex min-h-tocco items-center self-start font-medium text-accento underline"
            >
              {t('scaricaCsv')}
            </ApriFile>
          ) : null}
        </div>
        {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
        {elenco.data?.spedizioni.length === 0 ? (
          <p className="px-4 pb-4 text-neutro-600">
            {filtrato ? t('nessunaFiltro') : t('nessuna')}
          </p>
        ) : null}
        <ElencoRighe>
          {sede
            ? elenco.data?.spedizioni.map((s) => (
                <RigaSpedizione
                  key={s.id}
                  tenantId={tenantId}
                  sedeId={sede.id}
                  spedizione={s}
                  approva={approva}
                />
              ))
            : null}
        </ElencoRighe>
      </Scheda>
    </ContenitorePagina>
  );
}
