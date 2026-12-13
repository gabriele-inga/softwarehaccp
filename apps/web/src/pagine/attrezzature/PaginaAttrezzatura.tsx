import type { SchedaAttrezzatura } from '@haccp/shared';
import {
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  querySchedaAttrezzatura,
  urlEtichettaAttrezzatura,
  useCollegaPunto,
  useModificaAttrezzatura,
} from '../../api/attrezzature.js';
import { BASE_API } from '../../api/client.js';
import { queryContesto, queryLocali, queryPunti } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { StrumentiAttrezzatura } from '../strumenti/StrumentiAttrezzatura.js';
import { Manutenzioni } from './Manutenzioni.js';

const rotta = getRouteApi('/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId');
const classeCampo = classiControllo();

function ModificaDati({
  tenantId,
  scheda,
  onFine,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  onFine: () => void;
}) {
  const { t } = useTranslation('attrezzature');
  const idLocale = useId();
  const locali = useQuery(queryLocali(tenantId, scheda.sedeId));
  const modifica = useModificaAttrezzatura(tenantId, scheda.sedeId, scheda.id);
  const [nome, setNome] = useState(scheda.nome);
  const [tipo, setTipo] = useState(scheda.tipo ?? '');
  const [marcaModello, setMarcaModello] = useState(scheda.marcaModello ?? '');
  const [matricola, setMatricola] = useState(scheda.matricola ?? '');
  const [localeId, setLocaleId] = useState(scheda.localeId ?? '');

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    modifica.mutate(
      { nome: nome.trim(), tipo, marcaModello, matricola, localeId: localeId || null },
      { onSuccess: onFine },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('modificaDati')}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={80}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('marcaModello')}
        value={marcaModello}
        maxLength={120}
        onChange={(e) => {
          setMarcaModello(e.target.value);
        }}
      />
      <Campo
        etichetta={t('matricola')}
        value={matricola}
        maxLength={80}
        onChange={(e) => {
          setMatricola(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium">
          {t('locale')}
        </label>
        <select
          id={idLocale}
          className={classeCampo}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      <InviaModulo
        inCorso={modifica.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
      <Pulsante variante="fantasma" className="self-start" onClick={onFine}>
        {t('annulla')}
      </Pulsante>
    </form>
  );
}

function CollegaPunto({ tenantId, scheda }: { tenantId: string; scheda: SchedaAttrezzatura }) {
  const { t } = useTranslation('attrezzature');
  const id = useId();
  const punti = useQuery(queryPunti(tenantId, scheda.sedeId));
  const collega = useCollegaPunto(tenantId, scheda.sedeId);
  const [puntoId, setPuntoId] = useState('');
  const liberi = (punti.data?.punti ?? []).filter((p) => !p.attrezzaturaId && p.attivo);
  if (liberi.length === 0) return null;
  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!puntoId) return;
        collega.mutate(
          { puntoId, attrezzaturaId: scheda.id },
          {
            onSuccess: () => {
              setPuntoId('');
            },
          },
        );
      }}
    >
      <label htmlFor={id} className="font-medium">
        {t('collegaPunto')}
      </label>
      <select
        id={id}
        className={classeCampo}
        value={puntoId}
        onChange={(e) => {
          setPuntoId(e.target.value);
        }}
      >
        <option value="">{t('scegliPunto')}</option>
        {liberi.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </select>
      {collega.error ? <AvvisoErrore errore={collega.error} /> : null}
      <InviaModulo
        inCorso={collega.isPending}
        testo={t('collega')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** F-047: scheda dell'attrezzatura (aperta anche dal suo QR), con le manutenzioni (F-048). */
export function PaginaAttrezzatura() {
  const { t } = useTranslation('attrezzature');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId, sedeId, attrezzaturaId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaAttrezzatura(tenantId, sedeId, attrezzaturaId));
  const modifica = useModificaAttrezzatura(tenantId, sedeId, attrezzaturaId);
  const collega = useCollegaPunto(tenantId, sedeId);
  const [inModifica, setInModifica] = useState(false);
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const livelloManutenzioni = contesto.data?.permessi.manutenzioni.livello;
  const a = scheda.data;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={a?.nome ?? '…'} />
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
      {a ? (
        <>
          {inModifica ? (
            <ModificaDati
              tenantId={tenantId}
              scheda={a}
              onFine={() => {
                setInModifica(false);
              }}
            />
          ) : (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-neutro-600">{t('tipo')}:</dt>
                <dd>{a.tipo ?? '—'}</dd>
                <dt className="text-neutro-600">{t('marcaModello')}:</dt>
                <dd>{a.marcaModello ?? '—'}</dd>
                <dt className="text-neutro-600">{t('matricola')}:</dt>
                <dd>{a.matricola ?? '—'}</dd>
                <dt className="text-neutro-600">{t('stato')}:</dt>
                <dd>{a.attiva ? t('attiva') : t('disattivata')}</dd>
              </dl>
              <Pulsante asChild variante="secondario" className="self-start">
                <ApriFile
                  sorgente={sorgenteUrl(
                    tAnteprima('nomi.etichettaAttrezzatura'),
                    `${BASE_API}${urlEtichettaAttrezzatura(tenantId, sedeId, a.id)}`,
                  )}
                >
                  {t('etichetta')}
                </ApriFile>
              </Pulsante>
              {gestione ? (
                <div className="flex flex-wrap gap-2">
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      setInModifica(true);
                    }}
                  >
                    {t('modificaDati')}
                  </Pulsante>
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      modifica.mutate({ attiva: !a.attiva });
                    }}
                  >
                    {a.attiva ? t('disattiva') : t('riattiva')}
                  </Pulsante>
                </div>
              ) : null}
              {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
            </section>
          )}
          <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
            <h2 className="text-titolo-sezione">{t('punti')}</h2>
            {a.punti.length === 0 ? <p className="text-neutro-600">{t('nessunPunto')}</p> : null}
            <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
              {a.punti.map((p) => (
                <li
                  key={p.id}
                  className="flex min-h-tocco items-center justify-between gap-2 py-1 pr-2 pl-4"
                >
                  <Link
                    to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                    params={{ tenantId, sedeId, puntoId: p.id }}
                    className="min-h-tocco content-center font-medium text-accento hover:underline"
                  >
                    {p.nome}
                  </Link>
                  {gestione ? (
                    <Pulsante
                      variante="fantasma"
                      dimensione="compatto"
                      aria-label={t('scollega', { nome: p.nome })}
                      onClick={() => {
                        collega.mutate({ puntoId: p.id, attrezzaturaId: null });
                      }}
                    >
                      {t('scollegaBreve')}
                    </Pulsante>
                  ) : null}
                </li>
              ))}
            </ElencoRighe>
            {gestione ? <CollegaPunto tenantId={tenantId} scheda={a} /> : null}
          </section>
          <StrumentiAttrezzatura tenantId={tenantId} sedeId={sedeId} attrezzaturaId={a.id} />
          <Manutenzioni
            tenantId={tenantId}
            scheda={a}
            gestionePiani={gestione || livelloManutenzioni === 'gestione'}
            scrittura={livelloManutenzioni === 'scrittura' || livelloManutenzioni === 'gestione'}
            puoAprireNc={['scrittura', 'gestione'].includes(
              contesto.data?.permessi.nc.livello ?? '',
            )}
          />
        </>
      ) : null}
    </ContenitorePagina>
  );
}
