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
import { ArrowLeft } from 'lucide-react';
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
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  InviaModulo,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { formattaData, Scarica } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/dati-legali');

/** Tipi ammessi per visura e ricevuta: gli stessi dell'archivio documenti (PDF e immagini). */
const TIPI_ALLEGATO = 'application/pdf,image/jpeg,image/png,image/webp';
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
    <Scheda className="flex flex-col gap-3">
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
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        const valori = modulo.valida(e);
        if (valori) salva.mutate(valori);
      }}
    >
      <Scheda className="flex flex-col gap-4">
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
      <Scheda className="flex flex-col gap-4">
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
      <Scheda className="flex flex-col gap-4">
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
        <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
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
  return (
    <Scheda className="flex flex-col gap-3">
      <IntestazioneScheda titolo={t('personali.titolo')} descrizione={t('personali.spiegazione')} />
      {cancella.isSuccess ? <AvvisoOk>{t('personali.cancellati')}</AvvisoOk> : null}
      {cancella.error ? <AvvisoErrore errore={cancella.error} /> : null}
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
            type="button"
            variante="critico"
            disabled={cancella.isPending}
            onClick={() => {
              if (window.confirm(t('personali.conferma')))
                cancella.mutate(undefined, { onSuccess: onCancellati });
            }}
          >
            {t('personali.cancella')}
          </Pulsante>
        ) : null}
      </div>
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
    <>
      <form
        noValidate
        key={s.aggiornatoIl ?? 'nuova'}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          const valori = modulo.valida(e);
          if (valori) salva.mutate(valori);
        }}
      >
        <Scheda className="flex flex-col gap-4">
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
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('salva')}
            testoInCorso={t('salvataggio')}
          />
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
    </>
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          d?.aggiornatoIl
            ? t('aggiornatoIl', { data: formattaData(new Date(d.aggiornatoIl)) })
            : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/altro"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {!d && !dati.error ? <p role="status">{t('caricamento')}</p> : null}
      {d ? (
        <>
          {d.puoModificare ? null : (
            <Avviso>
              <p>{t('soloLettura')}</p>
            </Avviso>
          )}
          <ModuloAzienda
            key={versioneModulo}
            campi={d.campi}
            disabilitati={!d.puoModificare}
            tenantId={tenantId}
          />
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
