import type { AnagraficaIspezione } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { queryIspezione, useAvvioIspezione, type PeriodoIspezione } from '../../api/ispezione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Scarica } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/ispezione');
const data = (giorno: string) => giorno.split('-').reverse().join('/');
const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

function Sezione({
  id,
  titolo,
  vuoto,
  voci,
}: {
  id: string;
  titolo: string;
  vuoto: string;
  voci: readonly Voce[];
}) {
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby={id}
    >
      <h2 id={id} className="text-titolo-sezione">
        {titolo}
      </h2>
      {voci.length === 0 ? <p className="text-neutro-600">{vuoto}</p> : null}
      {voci.length > 0 ? (
        <ul className="-mx-4 -mb-4 flex flex-col divide-y divide-bordo border-t border-bordo">
          {voci.map((v) => (
            <li key={v.chiave} className="flex flex-col gap-1 px-4 py-3">
              <span className="font-medium">{v.testo}</span>
              {v.dettaglio ? <span className="text-sm text-neutro-600">{v.dettaglio}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

interface Voce {
  chiave: string;
  testo: ReactNode;
  dettaglio?: ReactNode;
}
const insieme = (parti: readonly (string | null | false)[]) => parti.filter(Boolean).join(' · ');

/** F-171: voci di "Impresa e sede" (solo quelle compilate). */
function vociAnagrafica(
  tenantId: string,
  a: AnagraficaIspezione,
  t: TFunction<'ispezione'>,
): Voce[] {
  const z = a.azienda;
  const s = a.scia;
  const voci: Voce[] = [
    {
      chiave: 'impresa',
      testo: a.ragioneSociale,
      dettaglio: insieme([
        a.piva && t('piva', { v: a.piva }),
        a.codiceFiscale && t('cf', { v: a.codiceFiscale }),
      ]),
    },
  ];
  const nome = [z?.titolareNome, z?.titolareCognome].filter(Boolean).join(' ');
  if (z && (nome || z.titolareQualifica))
    voci.push({
      chiave: 'titolare',
      testo: t('voceTitolare', { qualifica: z.titolareQualifica ?? t('titolare'), nome }),
      dettaglio: insieme([
        z.titolareCodiceFiscale && t('cf', { v: z.titolareCodiceFiscale }),
        z.titolareTelefono && t('telefono', { v: z.titolareTelefono }),
        z.titolareEmail && t('email', { v: z.titolareEmail }),
      ]),
    });
  const sedeLegale = z
    ? [
        z.sedeLegaleIndirizzo,
        [z.sedeLegaleCap, z.sedeLegaleComune, z.sedeLegaleProvincia && `(${z.sedeLegaleProvincia})`]
          .filter(Boolean)
          .join(' '),
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  if (sedeLegale) voci.push({ chiave: 'sede-legale', testo: t('sedeLegale', { v: sedeLegale }) });
  if (z && (z.numeroRea || z.cameraCommercio || z.pec))
    voci.push({
      chiave: 'registro',
      testo: insieme([
        z.numeroRea && t('rea', { v: z.numeroRea }),
        z.pec && t('pec', { v: z.pec }),
      ]),
      dettaglio: z.cameraCommercio ? t('cciaa', { v: z.cameraCommercio }) : undefined,
    });
  const allegato = (chiave: string, titolo: string, x: AnagraficaIspezione['visura']) =>
    x
      ? voci.push({
          chiave,
          testo: x.versione ? (
            <Scarica tenantId={tenantId} fileId={x.versione.fileId} nome={titolo} />
          ) : (
            titolo
          ),
          dettaglio: x.dataDocumento
            ? t('documentoDel', { data: data(x.dataDocumento) })
            : undefined,
        })
      : 0;
  allegato('visura', t('visura'), a.visura);
  if (s && (s.numeroProtocollo || s.dataPresentazione || s.comuneSuap || s.attivitaDichiarate))
    voci.push({
      chiave: 'scia',
      testo: s.numeroProtocollo ? t('voceScia', { v: s.numeroProtocollo }) : t('scia'),
      dettaglio: insieme([
        s.dataPresentazione && t('presentataIl', { data: data(s.dataPresentazione) }),
        s.comuneSuap,
        s.attivitaDichiarate && t('attivita', { v: s.attivitaDichiarate }),
      ]),
    });
  if (s?.riconoscimentoNumero)
    voci.push({
      chiave: 'riconoscimento',
      testo: t('riconoscimento', { v: s.riconoscimentoNumero }),
      dettaglio: s.riconoscimentoData
        ? t('delGiorno', { data: data(s.riconoscimentoData) })
        : undefined,
    });
  allegato('ricevuta', t('ricevuta'), a.ricevuta);
  return voci;
}

function VistaIspezione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('ispezione');
  const contesto = useQuery(queryContesto(tenantId));
  const [periodo, setPeriodo] = useState<PeriodoIspezione>({});
  const vista = useQuery(queryIspezione(tenantId, sedeId, periodo));
  const avvio = useAvvioIspezione(tenantId, sedeId);
  const pacchetto = useRichiediExport(tenantId);
  const avviata = useRef(false);
  useEffect(() => {
    if (avviata.current) return;
    avviata.current = true;
    avvio.mutate({});
  }, [avvio]);
  const v = vista.data;
  const dal = periodo.dal ?? v?.dal ?? '';
  const al = periodo.al ?? v?.al ?? '';
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const schermoIntero =
    typeof document !== 'undefined' && document.fullscreenEnabled
      ? () => void document.documentElement.requestFullscreen()
      : null;
  return (
    <>
      <fieldset className="grid gap-3 rounded-lg bg-superficie p-4 shadow-scheda sm:grid-cols-2">
        <legend className="sr-only">{t('periodo')}</legend>
        <Campo
          etichetta={t('dal')}
          type="date"
          value={dal}
          max={al || undefined}
          onChange={(e) => {
            const x = e.target.value;
            if (x) setPeriodo({ dal: x, al });
          }}
        />
        <Campo
          etichetta={t('al')}
          type="date"
          value={al}
          min={dal || undefined}
          onChange={(e) => {
            const x = e.target.value;
            if (x) setPeriodo({ dal, al: x });
          }}
        />
      </fieldset>
      <div className="flex flex-wrap gap-3">
        {esporta && v ? (
          <Pulsante
            type="button"
            disabled={pacchetto.isPending}
            onClick={() => {
              pacchetto.mutate({ tipo: 'pacchetto_ispezione', sedeId, dal, al });
            }}
          >
            {t('pacchetto')}
          </Pulsante>
        ) : null}
        {schermoIntero ? (
          <Pulsante type="button" variante="secondario" onClick={schermoIntero}>
            {t('schermoIntero')}
          </Pulsante>
        ) : null}
      </div>
      {pacchetto.isSuccess ? (
        <AvvisoOk>
          {t('pacchettoRichiesto')}{' '}
          <Link
            to="/t/$tenantId/esportazioni"
            params={{ tenantId }}
            className="font-medium underline"
          >
            {t('vaiEsportazioni')}
          </Link>
        </AvvisoOk>
      ) : null}
      {pacchetto.error ? <AvvisoErrore errore={pacchetto.error} /> : null}
      {avvio.error ? <AvvisoErrore errore={avvio.error} /> : null}
      {vista.error ? <AvvisoErrore errore={vista.error} /> : null}
      {v ? (
        <>
          {v.anagrafica ? (
            // F-171: impresa, titolare e SCIA della sede, prima di tutto il resto.
            <Sezione
              id="ispezione-anagrafica"
              titolo={t('anagrafica')}
              vuoto={t('nessunaAnagrafica')}
              voci={vociAnagrafica(tenantId, v.anagrafica, t)}
            />
          ) : null}
          {v.manuale !== undefined && v.documenti !== null ? (
            // F-174: il manuale HACCP della sede in evidenza, prima di tutto il resto.
            <Sezione
              id="ispezione-manuale"
              titolo={t('manuale')}
              vuoto={t('nessunManuale')}
              voci={
                v.manuale
                  ? [
                      {
                        chiave: v.manuale.documentoId,
                        testo: v.manuale.versione ? (
                          <Scarica
                            tenantId={tenantId}
                            fileId={v.manuale.versione.fileId}
                            nome={v.manuale.titolo}
                          />
                        ) : (
                          v.manuale.titolo
                        ),
                        dettaglio: v.manuale.versione
                          ? v.manuale.versione.approvataIl
                            ? t('manualeApprovato', {
                                numero: v.manuale.versione.numero,
                                data: giornoDi(v.manuale.versione.approvataIl),
                              })
                            : t('manualeVersione', { numero: v.manuale.versione.numero })
                          : t('manualeNonApprovato'),
                      },
                    ]
                  : []
              }
            />
          ) : null}
          {v.piani ? (
            <Sezione
              id="ispezione-piani"
              titolo={t('piani')}
              vuoto={t('nessunPiano')}
              voci={v.piani.map((p) => ({
                chiave: p.id,
                testo: t('piano', { titolo: p.titolo, versione: p.versione }),
                dettaglio: [
                  p.aziendale ? t('pianoAziendale') : t('sede'),
                  p.approvataIl ? t('approvatoIl', { data: giornoDi(p.approvataIl) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }))}
            />
          ) : null}
          {v.registri ? (
            <Sezione
              id="ispezione-registri"
              titolo={t('registri')}
              vuoto={t('nessunRegistro')}
              voci={v.registri.map((r) => ({
                chiave: r.puntoId,
                testo: t('registro', { registro: r.registro, punto: r.punto }),
                dettaglio: t('dettaglioRegistro', {
                  count: r.numero,
                  nonConformi: r.nonConformi,
                  ultima: giornoDi(r.ultima),
                }),
              }))}
            />
          ) : null}
          {v.nc ? (
            <Sezione
              id="ispezione-nc"
              titolo={t('nc')}
              vuoto={t('nessunaNc')}
              voci={v.nc.map((n) => ({
                chiave: n.id,
                testo: t('voceNc', { codice: n.codice, titolo: n.titolo }),
                dettaglio: t('dettaglioNc', {
                  stato: t(`statiNc.${n.stato}`),
                  data: giornoDi(n.rilevataIl),
                }),
              }))}
            />
          ) : null}
          {v.documenti ? (
            <Sezione
              id="ispezione-documenti"
              titolo={t('documenti')}
              vuoto={t('nessunDocumento')}
              voci={v.documenti.map((d) => ({
                chiave: d.id,
                testo: d.titolo,
                dettaglio: t('dettaglioDocumento', {
                  categoria: d.categoria,
                  ambito: d.aziendale ? t('pianoAziendale') : t('sede'),
                  scadenza: d.scadenza
                    ? t('scadeIl', { data: data(d.scadenza) })
                    : t('senzaScadenza'),
                }),
              }))}
            />
          ) : null}
          {v.attestati ? (
            <Sezione
              id="ispezione-attestati"
              titolo={t('attestati')}
              vuoto={t('nessunAttestato')}
              voci={v.attestati.map((a) => ({
                chiave: a.id,
                testo: t('voceAttestato', { addetto: a.addetto, tipo: a.tipo }),
                dettaglio: a.scadeIl ? t('scadeIl', { data: data(a.scadeIl) }) : t('senzaScadenza'),
              }))}
            />
          ) : null}
          {v.ddt ? (
            <Sezione
              id="ispezione-ddt"
              titolo={t('ddt')}
              vuoto={t('nessunDdt')}
              voci={v.ddt.map((d) => ({
                chiave: d.id,
                testo: t('voceDdt', { numero: d.numero, data: data(d.data) }),
                dettaglio: d.fornitore,
              }))}
            />
          ) : null}
          {v.verifiche ? (
            <Sezione
              id="ispezione-verifiche"
              titolo={t('verifiche')}
              vuoto={t('nessunaVerifica')}
              voci={v.verifiche.map((x) => ({
                chiave: x.id,
                testo: (
                  <Link
                    to="/t/$tenantId/verifiche/$verificaId"
                    params={{ tenantId, verificaId: x.id }}
                    className="text-accento underline"
                  >
                    {t('voceVerifica', { titolo: x.titolo, data: data(x.pianificataIl) })}
                  </Link>
                ),
                dettaglio:
                  x.stato === 'completata' && x.eseguitaIl
                    ? t('verificaCompletata', {
                        count: x.nonConformi,
                        data: giornoDi(x.eseguitaIl),
                      })
                    : t('verificaPianificata'),
              }))}
            />
          ) : null}
          {v.lottiInGiacenza !== null && v.lottiInGiacenza > 0 ? (
            <p className="flex flex-wrap items-center gap-3">
              <span>{t('lotti', { count: v.lottiInGiacenza })}</span>
              <Link
                to="/t/$tenantId/lotti"
                params={{ tenantId }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
              >
                {t('vediLotti')}
              </Link>
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** F-148: modalità ispezione della sede corrente, in sola lettura. */
export function PaginaIspezione() {
  const { t } = useTranslation('ispezione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {sede ? <VistaIspezione key={sede.id} tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
