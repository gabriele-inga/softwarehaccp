import { classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAddetti } from '../../api/addetti.js';
import { queryAttestati, useArchiviaAttestato, useNuovoAttestato } from '../../api/formazione.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt, StatoScadenzaDoc } from '../documenti/comune.js';
import { RequisitiRegionali } from '../regionale/comune.js';

const rotta = getRouteApi('/t/$tenantId/formazione');
const classeCampo = classiControllo();

function NuovoAttestato({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('formazione');
  const id = useId();
  const addetti = useQuery(queryAddetti(tenantId, false));
  const crea = useNuovoAttestato(tenantId);
  const [addettoId, setAddettoId] = useState('');
  const [tipo, setTipo] = useState('');
  const [ente, setEnte] = useState('');
  const [rilasciatoIl, setRilasciatoIl] = useState('');
  const [scadeIl, setScadeIl] = useState('');
  const [preavviso, setPreavviso] = useState('');
  const [file, setFile] = useState<string[]>([]);
  const [tentato, setTentato] = useState(false);
  const valido = addettoId !== '' && tipo.trim() !== '' && rilasciatoIl !== '';

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    crea.mutate(
      {
        addettoId,
        tipo: tipo.trim(),
        ente,
        rilasciatoIl,
        scadeIl: scadeIl || null,
        preavvisoGiorni: preavviso ? Number(preavviso) : null,
        fileId: file[0] ?? null,
      },
      {
        onSuccess: () => {
          setTipo('');
          setEnte('');
          setRilasciatoIl('');
          setScadeIl('');
          setPreavviso('');
          setFile([]);
          setTentato(false);
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium">
          {t('addetto')}
        </label>
        <select
          id={id}
          className={classeCampo}
          value={addettoId}
          onChange={(e) => {
            setAddettoId(e.target.value);
          }}
        >
          <option value="">{t('scegliAddetto')}</option>
          {(addetti.data?.addetti ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome} {a.cognome}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={120}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('ente')}
        value={ente}
        maxLength={160}
        onChange={(e) => {
          setEnte(e.target.value);
        }}
      />
      <Campo
        etichetta={t('rilasciatoIl')}
        type="date"
        value={rilasciatoIl}
        onChange={(e) => {
          setRilasciatoIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('scadeIl')}
        aiuto={t('aiutoScadenza')}
        type="date"
        value={scadeIl}
        onChange={(e) => {
          setScadeIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        inputMode="numeric"
        value={preavviso}
        onChange={(e) => {
          setPreavviso(e.target.value.replace(/\D/g, '').slice(0, 3));
        }}
      />
      <CampoAllegato
        tenantId={tenantId}
        sedeId={null}
        etichetta={t('file')}
        valore={file}
        onValore={(v) => {
          setFile(v.slice(-1));
        }}
        funzionalita="formazione"
      />
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <InviaModulo inCorso={crea.isPending} testo={t('aggiungi')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-059: attestati di formazione (il Dipendente vede solo i propri). */
export function PaginaFormazione() {
  const { t } = useTranslation('formazione');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const attestati = useQuery(queryAttestati(tenantId));
  const archivia = useArchiviaAttestato(tenantId);
  const livello = contesto.data?.permessi.formazione.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const leggeAnagrafica = contesto.data?.permessi.anagrafica.livello !== 'nessuno';
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={contesto.data && !leggeAnagrafica ? t('soloPropri') : t('spiegazione')}
      />
      {/* ── corsia B ── F-230: requisiti formativi della Regione */}
      <RequisitiRegionali
        tenantId={tenantId}
        gestisce={contesto.data?.permessi.config_registri.livello === 'gestione'}
      />
      {/* ── fine corsia B ── */}
      {attestati.error ? <AvvisoErrore errore={attestati.error} /> : null}
      {attestati.isSuccess && attestati.data.attestati.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {attestati.data?.attestati.map((a) => (
          <li key={a.id} className="flex flex-col gap-1 px-4 py-3">
            <span className="font-medium">
              {a.addetto} · {a.tipo}
            </span>
            <span className="text-sm text-neutro-600">
              {[a.ente, t('rilasciato', { data: dataIt(a.rilasciatoIl) })]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {a.scadeIl ? (
              <span className="flex flex-wrap items-center gap-2">
                <StatoScadenzaDoc stato={a.statoScadenza} scadenza={a.scadeIl} />
              </span>
            ) : (
              <span className="text-sm">{t('senzaScadenza')}</span>
            )}
            {a.fileId ? (
              <LinkAllegato tenantId={tenantId} fileId={a.fileId} testo={t('apriFile')} />
            ) : null}
            {scrittura ? (
              <button
                type="button"
                className="min-h-tocco self-start font-medium text-accento underline"
                aria-label={t('archiviaDi', { tipo: a.tipo, addetto: a.addetto })}
                onClick={() => {
                  archivia.mutate(a.id);
                }}
              >
                {t('archivia')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {archivia.error ? <AvvisoErrore errore={archivia.error} /> : null}
      {scrittura && leggeAnagrafica ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-titolo-sezione">{t('nuovo')}</h2>
          <NuovoAttestato tenantId={tenantId} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
