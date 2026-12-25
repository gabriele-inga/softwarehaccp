import {
  schemaModificaDatiLegali,
  schemaModificaScia,
  type AllegatoLegale,
  type CampiDatiLegali,
  type CampiScia,
  type DatiModificaDatiLegali,
  type DatiModificaScia,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryDatiLegali,
  queryScia,
  urlExportTitolare,
  useAllegaRicevuta,
  useAllegaVisura,
  useCancellaTitolare,
  useSalvaDatiLegali,
  useSalvaScia,
} from '../../api/dati-legali.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  InviaModulo,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { formattaData, Scarica } from '../documenti/comune.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/dati-legali');

/** Tipi ammessi per visura e ricevuta: gli stessi dell'archivio documenti (PDF e immagini). */
const TIPI_ALLEGATO = 'application/pdf,image/jpeg,image/png,image/webp';
/** F-270: dati a sinistra, documenti e azioni a destra; sul telefono uno sotto l'altro. */
const classeColonne =
  'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]';
const dataItaliana = (giorno: string) => giorno.split('-').reverse().join('/');

/** Modulo: legge i valori, li valida con lo schema condiviso e mostra gli errori per campo. */
function useModulo<T>(schema: { safeParse: (v: unknown) => { success: boolean } }) {
  const [campi, setCampi] = useState<ErroriCampi>({});
  return {
    campi,
    valida(e: FormEvent<HTMLFormElement>): T | null {
      e.preventDefault();
      const valori = valoriModulo(e.currentTarget);
      if (schema.safeParse(valori).success) {
        setCampi({});
        return valori as T;
      }
      setCampi(erroriLocali(schema as never, valori) as ErroriCampi);
      return null;
    },
  };
}

/** Documento allegato (visura o ricevuta) con il caricamento di una nuova versione. */
function Allegato({
  tenantId,
  titolo,
  spiegazione,
  allegato,
  puoAllegare,
  allega,
}: {
  tenantId: string;
  titolo: string;
  spiegazione: string;
  allegato: AllegatoLegale | null;
  puoAllegare: boolean;
  allega: {
    mutate: (v: { file: File; dataDocumento: string | null }, o: { onSuccess: () => void }) => void;
    isPending: boolean;
    isSuccess: boolean;
    error: unknown;
  };
}) {
  const { t } = useTranslation('datiLegali');
  const idFile = useId();
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState('');
  const [tentato, setTentato] = useState(false);
  const [chiave, setChiave] = useState(0);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!file) return;
    allega.mutate(
      { file, dataDocumento: data || null },
      {
        onSuccess: () => {
          setFile(null);
          setData('');
          setTentato(false);
          setChiave((k) => k + 1);
        },
      },
    );
  }

  return (
    <Scheda>
      <IntestazioneScheda titolo={titolo} descrizione={spiegazione} />
      {allegato ? (
        <div className="flex flex-col gap-1">
          {allegato.versione ? (
            <Scarica
              tenantId={tenantId}
              fileId={allegato.versione.fileId}
              nome={allegato.versione.nomeFile}
            />
          ) : (
            <p>{t('allegato.inAttesa')}</p>
          )}
          <span className="text-sm text-neutro-600">
            {[
              allegato.dataDocumento
                ? t('allegato.delGiorno', { data: dataItaliana(allegato.dataDocumento) })
                : t('allegato.senzaData'),
              allegato.versione ? t('allegato.versione', { n: allegato.versione.numero }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <Link
            to="/t/$tenantId/documenti/$documentoId"
            params={{ tenantId, documentoId: allegato.documentoId }}
            className="flex min-h-tocco items-center font-medium text-accento underline"
          >
            {t('allegato.apriArchivio')}
          </Link>
        </div>
      ) : (
        <p className="text-neutro-600">{t('allegato.nessuno')}</p>
      )}
      {allega.isSuccess ? <AvvisoOk>{t('allegato.salvato')}</AvvisoOk> : null}
      {puoAllegare ? (
        <form noValidate onSubmit={invia} className="flex flex-col gap-4" key={chiave}>
          <div className="flex flex-col gap-1">
            <label htmlFor={idFile} className="font-medium">
              {t('allegato.file')}
            </label>
            <input
              id={idFile}
              type="file"
              accept={TIPI_ALLEGATO}
              className="min-h-tocco"
              aria-invalid={tentato && !file ? true : undefined}
              onChange={(ev) => {
                setFile(ev.target.files?.[0] ?? null);
              }}
            />
            {tentato && !file ? (
              <p className="text-sm text-tono-critico">{t('allegato.fileObbligatorio')}</p>
            ) : null}
          </div>
          <Campo
            etichetta={t('allegato.data')}
            type="date"
            value={data}
            onChange={(ev) => {
              setData(ev.target.value);
            }}
          />
          {allega.error ? <AvvisoErrore errore={allega.error} /> : null}
          <InviaModulo
            inCorso={allega.isPending}
            testo={allegato ? t('allegato.sostituisci') : t('allegato.allega')}
            testoInCorso={t('allegato.caricamento')}
          />
        </form>
      ) : null}
    </Scheda>
  );
}

function ModuloAzienda({
  campi,
  disabilitati,
  tenantId,
}: {
  campi: CampiDatiLegali;
  disabilitati: boolean;
  tenantId: string;
}) {
  const { t } = useTranslation('datiLegali');
  const salva = useSalvaDatiLegali(tenantId);
  const modulo = useModulo<DatiModificaDatiLegali>(schemaModificaDatiLegali);
  const errori = { ...erroriServer(salva.error), ...modulo.campi };
  const campo = (nome: keyof CampiDatiLegali, etichetta: string, altro: object = {}) => (
    <Campo
      etichetta={etichetta}
      name={nome}
      defaultValue={campi[nome] ?? ''}
      disabled={disabilitati}
      errori={errori[nome]}
      {...altro}
    />
  );
  return (
    <form
      noValidate
      aria-label={t('titolare.titolo')}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        const valori = modulo.valida(e);
        if (valori) salva.mutate(valori);
      }}
    >
      <Scheda className="gap-4">
        <IntestazioneScheda titolo={t('titolare.titolo')} />
        <div className="grid gap-4 sm:grid-cols-2">
          {campo('titolareNome', t('titolare.nome'), { autoComplete: 'off', maxLength: 100 })}
          {campo('titolareCognome', t('titolare.cognome'), { autoComplete: 'off', maxLength: 100 })}
        </div>
        {campo('titolareCodiceFiscale', t('titolare.codiceFiscale'), {
          autoCapitalize: 'characters',
          maxLength: 16,
        })}
        {campo('titolareQualifica', t('titolare.qualifica'), {
          aiuto: t('titolare.aiutoQualifica'),
          maxLength: 100,
        })}
        <div className="grid gap-4 sm:grid-cols-2">
          {campo('titolareTelefono', t('titolare.telefono'), { type: 'tel', maxLength: 30 })}
          {campo('titolareEmail', t('titolare.email'), { type: 'email', maxLength: 254 })}
        </div>
      </Scheda>
      <Scheda className="gap-4">
        <IntestazioneScheda titolo={t('sedeLegale.titolo')} />
        {campo('sedeLegaleIndirizzo', t('sedeLegale.indirizzo'), { maxLength: 200 })}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          {campo('sedeLegaleComune', t('sedeLegale.comune'), { maxLength: 100 })}
          {campo('sedeLegaleProvincia', t('sedeLegale.provincia'), {
            autoCapitalize: 'characters',
            maxLength: 2,
          })}
          {campo('sedeLegaleCap', t('sedeLegale.cap'), { inputMode: 'numeric', maxLength: 5 })}
        </div>
      </Scheda>
      <Scheda className="gap-4">
        <IntestazioneScheda titolo={t('registro.titolo')} />
        <div className="grid gap-4 sm:grid-cols-2">
          {campo('numeroRea', t('registro.numeroRea'), { maxLength: 30 })}
          {campo('cameraCommercio', t('registro.cameraCommercio'), { maxLength: 100 })}
        </div>
        {campo('pec', t('registro.pec'), { type: 'email', maxLength: 254 })}
      </Scheda>
      {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {disabilitati ? null : (
        <Pulsante
          type="submit"
          className="md:min-w-40 md:self-end"
          disabled={salva.isPending}
          aria-busy={salva.isPending}
        >
          {salva.isPending ? t('salvataggio') : t('salva')}
        </Pulsante>
      )}
    </form>
  );
}

/** Export e cancellazione dei dati personali del titolare (docs/10). */
function DatiPersonali({
  tenantId,
  presenti,
  onCancellati,
}: {
  tenantId: string;
  presenti: boolean;
  onCancellati: () => void;
}) {
  const { t } = useTranslation('datiLegali');
  const { t: tAnteprima } = useTranslation('anteprima');
  const cancella = useCancellaTitolare(tenantId);
  const [chiede, setChiede] = useState(false);
  return (
    <Scheda>
      <IntestazioneScheda titolo={t('personali.titolo')} descrizione={t('personali.spiegazione')} />
      {cancella.isSuccess ? <AvvisoOk>{t('personali.cancellati')}</AvvisoOk> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Pulsante asChild variante="secondario">
          <ApriFile
            sorgente={sorgenteUrl(tAnteprima('nomi.datiTitolare'), urlExportTitolare(tenantId))}
          >
            {t('personali.scarica')}
          </ApriFile>
        </Pulsante>
        {presenti ? (
          <Pulsante
            variante="critico"
            onClick={() => {
              cancella.reset();
              setChiede(true);
            }}
          >
            {t('personali.cancella')}
          </Pulsante>
        ) : null}
      </div>
      {chiede ? (
        <PannelloConferma
          titolo={t('personali.cancella')}
          azione={t('personali.confermaCancella')}
          inCorso={cancella.isPending}
          errore={cancella.error}
          onChiudi={() => {
            setChiede(false);
          }}
          onConferma={() => {
            cancella.mutate(undefined, {
              onSuccess: () => {
                setChiede(false);
                onCancellati();
              },
            });
          }}
        >
          <p>{t('personali.conferma')}</p>
        </PannelloConferma>
      ) : null}
    </Scheda>
  );
}

function SciaDellaSede({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('datiLegali');
  const scia = useQuery(queryScia(tenantId, sedeId));
  const salva = useSalvaScia(tenantId, sedeId);
  const ricevuta = useAllegaRicevuta(tenantId, sedeId);
  const modulo = useModulo<DatiModificaScia>(schemaModificaScia);
  const idAttivita = useId();
  if (scia.error) return <AvvisoErrore errore={scia.error} />;
  if (!scia.data) return <p role="status">{t('caricamento')}</p>;
  const s = scia.data;
  const disabilitati = !s.puoModificare;
  const errori = { ...erroriServer(salva.error), ...modulo.campi };
  const campo = (nome: keyof CampiScia, etichetta: string, altro: object = {}) => (
    <Campo
      etichetta={etichetta}
      name={nome}
      defaultValue={s.campi[nome] ?? ''}
      disabled={disabilitati}
      errori={errori[nome]}
      {...altro}
    />
  );
  return (
    <div className={classeColonne}>
      <form
        noValidate
        aria-label={t('scia.titolo')}
        key={s.aggiornatoIl ?? 'nuova'}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          const valori = modulo.valida(e);
          if (valori) salva.mutate(valori);
        }}
      >
        <Scheda className="gap-4">
          <IntestazioneScheda titolo={t('scia.titolo')} descrizione={t('scia.spiegazione')} />
          <div className="grid gap-4 sm:grid-cols-2">
            {campo('numeroProtocollo', t('scia.numeroProtocollo'), { maxLength: 60 })}
            {campo('dataPresentazione', t('scia.dataPresentazione'), { type: 'date' })}
          </div>
          {campo('comuneSuap', t('scia.comuneSuap'), { maxLength: 120 })}
          <div className="flex flex-col gap-1">
            <label htmlFor={idAttivita} className="font-medium md:text-sm">
              {t('scia.attivitaDichiarate')}
            </label>
            <AreaTesto
              id={idAttivita}
              name="attivitaDichiarate"
              rows={3}
              maxLength={1000}
              defaultValue={s.campi.attivitaDichiarate ?? ''}
              disabled={disabilitati}
            />
          </div>
          <h3 className="font-medium">{t('scia.riconoscimento')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {campo('riconoscimentoNumero', t('scia.riconoscimentoNumero'), { maxLength: 60 })}
            {campo('riconoscimentoData', t('scia.riconoscimentoData'), { type: 'date' })}
          </div>
        </Scheda>
        {salva.isSuccess ? <AvvisoOk>{t('scia.salvata')}</AvvisoOk> : null}
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {disabilitati ? null : (
          <Pulsante
            type="submit"
            className="md:min-w-40 md:self-end"
            disabled={salva.isPending}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('salvataggio') : t('salva')}
          </Pulsante>
        )}
      </form>
      <Allegato
        tenantId={tenantId}
        titolo={t('scia.ricevuta')}
        spiegazione={t('scia.ricevutaSpiegazione')}
        allegato={s.ricevuta}
        puoAllegare={s.puoAllegare}
        allega={ricevuta}
      />
    </div>
  );
}

/** F-171: titolare, sede legale, REA, PEC e visura dell'azienda; SCIA della sede corrente. */
export function PaginaDatiLegali() {
  const { t } = useTranslation('datiLegali');
  const { tenantId } = rotta.useParams();
  const dati = useQuery(queryDatiLegali(tenantId));
  const visura = useAllegaVisura(tenantId);
  const { sede, caricate } = useSedeCorrente(tenantId);
  // Dopo la cancellazione dei dati del titolare il modulo riparte dai valori salvati.
  const [versioneModulo, setVersioneModulo] = useState(0);
  const d = dati.data;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        accessori={<AiutoSigla sigla="SCIA" />}
        sottotitolo={
          d?.aggiornatoIl
            ? t('aggiornatoIl', { data: formattaData(new Date(d.aggiornatoIl)) })
            : undefined
        }
        azioni={
          <AzioniPagina
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          />
        }
      />
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {!d && !dati.error ? <p role="status">{t('caricamento')}</p> : null}
      {d ? (
        <>
          {d.puoModificare ? null : (
            <Avviso>
              <p>{t('soloLettura')}</p>
            </Avviso>
          )}
          <div className={classeColonne}>
            <ModuloAzienda
              key={versioneModulo}
              campi={d.campi}
              disabilitati={!d.puoModificare}
              tenantId={tenantId}
            />
            <div className="flex flex-col gap-4">
              <Allegato
                tenantId={tenantId}
                titolo={t('visura.titolo')}
                spiegazione={t('visura.spiegazione')}
                allegato={d.visura}
                puoAllegare={d.puoAllegare}
                allega={visura}
              />
              {d.puoModificare ? (
                <DatiPersonali
                  tenantId={tenantId}
                  onCancellati={() => {
                    setVersioneModulo((v) => v + 1);
                  }}
                  presenti={[
                    d.campi.titolareNome,
                    d.campi.titolareCognome,
                    d.campi.titolareCodiceFiscale,
                    d.campi.titolareQualifica,
                    d.campi.titolareTelefono,
                    d.campi.titolareEmail,
                  ].some(Boolean)}
                />
              ) : null}
            </div>
          </div>
        </>
      ) : null}
      {caricate && !sede ? (
        <Avviso>
          <p>{t('scia.scegliSede')}</p>
        </Avviso>
      ) : null}
      {sede ? <SciaDellaSede key={sede.id} tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
