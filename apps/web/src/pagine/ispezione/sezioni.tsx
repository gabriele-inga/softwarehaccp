/**
 * Sezioni della vista per l'ispezione (F-148), condivise tra la modalità ispezione dell'app e la
 * vista senza account dell'organo di controllo (F-172). Lo scaricamento dei file è passato da
 * fuori: con la sessione (`Scarica`) oppure con il token del link.
 */
import type { AnagraficaIspezione, Ispezione, VistaIspettore } from '@haccp/shared';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dataOra } from '../registri/PaginaRegistri.js';

export const data = (giorno: string) => giorno.split('-').reverse().join('/');
export const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

export interface Voce {
  chiave: string;
  testo: ReactNode;
  dettaglio?: ReactNode;
  /** F-253: contenuto aggiuntivo sotto il dettaglio (testo di una procedura, rapporti). */
  altro?: ReactNode;
}

/** Collegamento di scaricamento di un file della vista. */
export type ScaricaFile = (fileId: string, nome: string) => ReactNode;

export function Sezione({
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
              <span className="font-medium break-words">{v.testo}</span>
              {v.dettaglio ? <span className="text-sm text-neutro-600">{v.dettaglio}</span> : null}
              {v.altro}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

const insieme = (parti: readonly (string | null | false)[]) => parti.filter(Boolean).join(' · ');

/** F-171: voci di "Impresa e sede" (solo quelle compilate). */
function vociAnagrafica(
  a: AnagraficaIspezione,
  t: TFunction<'ispezione'>,
  scarica: ScaricaFile,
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
          testo: x.versione ? scarica(x.versione.fileId, titolo) : titolo,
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

type Documento = NonNullable<Ispezione['documenti']>[number] & { fileId?: string | null };

/** Sezioni comuni alle due viste; `null` = sezione non visibile (permessi o non inclusa). */
export interface DatiSezioni {
  anagrafica?: Ispezione['anagrafica'];
  manuale?: Ispezione['manuale'];
  piani: Ispezione['piani'];
  /**
   * F-231: procedure operative in vigore (modalità ispezione con account). F-253: nella vista
   * dell'organo di controllo anche con il testo delle sezioni.
   */
  procedure?:
    | (NonNullable<Ispezione['procedure']>[number] & {
        sezioni?: { titolo: string; testo: string }[];
      })[]
    | null;
  /** F-253: strumenti di misura e verifiche del periodo (vista dell'organo di controllo). */
  strumenti?: VistaIspettore['strumenti'];
  registri: Ispezione['registri'];
  /** F-173: pulizie e sanificazioni del periodo con addetto. */
  pulizie?: Ispezione['pulizie'] | null;
  /** F-222: esiti delle analisi di laboratorio del periodo, con i referti. */
  analisi?: Ispezione['analisi'];
  nc: Ispezione['nc'];
  documenti: Documento[] | null;
  attestati: Ispezione['attestati'];
  ddt: Ispezione['ddt'];
}

export function SezioniIspezione({
  v,
  scarica,
  conManuale,
  storicoPulizie,
  planimetrie,
}: {
  v: DatiSezioni;
  scarica: ScaricaFile;
  /** Mostra la sezione del manuale (anche vuota). */
  conManuale: boolean;
  /** F-173: collegamento allo storico completo, se le pulizie del periodo sono più di quelle mostrate. */
  storicoPulizie?: ReactNode;
  /** F-226: planimetrie dei locali, subito dopo il manuale. */
  planimetrie?: ReactNode;
}) {
  const { t } = useTranslation('ispezione');
  const { t: tp } = useTranslation('pulizie');
  return (
    <>
      {v.anagrafica ? (
        // F-171: impresa, titolare e SCIA della sede, prima di tutto il resto.
        <Sezione
          id="ispezione-anagrafica"
          titolo={t('anagrafica')}
          vuoto={t('nessunaAnagrafica')}
          voci={vociAnagrafica(v.anagrafica, t, scarica)}
        />
      ) : null}
      {conManuale ? (
        // F-174: il manuale HACCP della sede in evidenza.
        <Sezione
          id="ispezione-manuale"
          titolo={t('manuale')}
          vuoto={t('nessunManuale')}
          voci={
            v.manuale
              ? [
                  {
                    chiave: v.manuale.documentoId,
                    testo: v.manuale.versione
                      ? scarica(v.manuale.versione.fileId, v.manuale.titolo)
                      : v.manuale.titolo,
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
      {planimetrie}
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
              // F-228: ultimo riesame periodico firmato.
              p.riesame
                ? p.riesame.ultimoIl
                  ? t('ultimoRiesame', { data: data(p.riesame.ultimoIl) })
                  : t('nessunRiesame')
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }))}
        />
      ) : null}
      {v.procedure ? (
        // F-231: procedure operative in vigore della sede e aziendali.
        <Sezione
          id="ispezione-procedure"
          titolo={t('procedure')}
          vuoto={t('nessunaProcedura')}
          voci={v.procedure.map((p) => ({
            chiave: p.id,
            testo: t('procedura', { titolo: p.titolo, versione: p.versione }),
            dettaglio: [
              p.aziendale ? t('pianoAziendale') : t('sede'),
              t('approvatoIl', { data: giornoDi(p.approvataIl) }),
            ].join(' · '),
            altro: p.sezioni?.length ? (
              <details className="text-sm">
                <summary className="flex min-h-tocco cursor-pointer items-center font-medium text-accento">
                  {t('testoProcedura')}
                </summary>
                <div className="flex flex-col gap-3 pt-2">
                  {p.sezioni.map((x) => (
                    <div key={x.titolo}>
                      <h3 className="font-semibold">{x.titolo}</h3>
                      <p className="break-words whitespace-pre-line">{x.testo}</p>
                    </div>
                  ))}
                </div>
              </details>
            ) : undefined,
          }))}
        />
      ) : null}
      {v.strumenti ? <SezioniStrumenti s={v.strumenti} scarica={scarica} /> : null}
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
      {v.pulizie ? (
        // F-173: pulizie e sanificazioni del periodo, con addetto e inserimenti tardivi. F-270: la
        // nota su quante se ne mostrano resta sotto la sua sezione anche su due colonne.
        <div className="flex flex-col gap-4">
          <Sezione
            id="ispezione-pulizie"
            titolo={t('pulizie')}
            vuoto={t('nessunaPulizia')}
            voci={v.pulizie.voci.map((p) => ({
              chiave: p.id,
              testo: t('vocePulizia', {
                attivita: tp(`attivitaNomi.${p.attivita}`),
                superficie: p.locale ? `${p.superficie} · ${p.locale}` : p.superficie,
              }),
              dettaglio: [
                t('dettaglioPulizia', { quando: dataOra(p.eseguitaIl), addetto: p.addetto }),
                p.tardiva ? t('tardivaPulizia') : null,
              ]
                .filter(Boolean)
                .join(' · '),
            }))}
          />
          {v.pulizie.totale > v.pulizie.voci.length ? (
            <p className="flex flex-wrap items-center gap-3">
              <span>
                {t('pulizieMostrate', {
                  mostrate: v.pulizie.voci.length,
                  totale: v.pulizie.totale,
                })}
              </span>
              {storicoPulizie}
            </p>
          ) : null}
        </div>
      ) : null}
      {v.analisi ? (
        // F-222: esiti di laboratorio del periodo; il testo apre il primo referto.
        <Sezione
          id="ispezione-analisi"
          titolo={t('analisi')}
          vuoto={t('nessunaAnalisi')}
          voci={v.analisi.map((a, n) => {
            const testo = t('voceAnalisi', { voce: a.voce, oggetto: a.oggetto });
            const [referto] = a.referti;
            return {
              chiave: `${a.campionatoIl}-${String(n)}`,
              testo: referto ? scarica(referto, testo) : testo,
              dettaglio: insieme([
                t('dettaglioAnalisi', {
                  data: data(a.campionatoIl),
                  laboratorio: a.laboratorio,
                  esito: t(`esitiAnalisi.${a.esito}`),
                }),
                a.numeroReferto && t('refertoAnalisi', { numero: a.numeroReferto }),
              ]),
            };
          })}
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
            testo: d.fileId ? scarica(d.fileId, d.titolo) : d.titolo,
            dettaglio: t('dettaglioDocumento', {
              categoria: d.categoria,
              ambito: d.aziendale ? t('pianoAziendale') : t('sede'),
              scadenza: d.scadenza ? t('scadeIl', { data: data(d.scadenza) }) : t('senzaScadenza'),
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
    </>
  );
}

/** F-253: strumenti di misura attivi e tarature o verifiche del periodo, con i rapporti. */
function SezioniStrumenti({
  s,
  scarica,
}: {
  s: NonNullable<VistaIspettore['strumenti']>;
  scarica: ScaricaFile;
}) {
  const { t } = useTranslation('ispezione');
  const numero = (n: number | null) => (n === null ? '—' : n.toLocaleString('it-IT'));
  return (
    <>
      <Sezione
        id="ispezione-strumenti"
        titolo={t('strumenti')}
        vuoto={t('nessunoStrumento')}
        voci={s.strumenti.map((x) => ({
          chiave: x.id,
          testo: t('voceStrumento', { nome: x.nome, tipo: t(`tipiStrumento.${x.tipo}`) }),
          dettaglio: insieme([
            x.codice && t('codiceStrumento', { codice: x.codice }),
            x.attrezzatura,
            x.ultimaVerificaIl &&
              x.ultimoEsito &&
              t('ultimaVerifica', {
                data: data(x.ultimaVerificaIl),
                esito: t(`esitiVerifica.${x.ultimoEsito}`),
              }),
            x.prossimaVerificaIl && t('prossimaVerifica', { data: data(x.prossimaVerificaIl) }),
          ]),
        }))}
      />
      <Sezione
        id="ispezione-verifiche-strumenti"
        titolo={t('verificheStrumenti')}
        vuoto={t('nessunaVerificaStrumento')}
        voci={s.verifiche.map((v, n) => ({
          chiave: `${v.eseguitaIl}-${String(n)}`,
          testo: t('voceVerificaStrumento', {
            strumento: v.codice ? `${v.strumento} (${v.codice})` : v.strumento,
            tipo: t(`tipiVerifica.${v.tipo}`),
            data: data(v.eseguitaIl),
          }),
          dettaglio: insieme([
            t(`esitiVerifica.${v.esito}`),
            (v.valoreRiferimento !== null || v.valoreLetto !== null) &&
              t('valoriVerifica', {
                riferimento: `${numero(v.valoreRiferimento)}${v.unitaMisura ? ` ${v.unitaMisura}` : ''}`,
                letto: `${numero(v.valoreLetto)}${v.unitaMisura ? ` ${v.unitaMisura}` : ''}`,
                tolleranza: numero(v.tolleranza),
              }),
            v.note,
          ]),
          altro: v.rapporti.length ? (
            <span className="flex flex-wrap items-center gap-x-3 text-sm">
              <span>{t('rapporti')}</span>
              {v.rapporti.map((r) => (
                <span key={r.fileId}>{scarica(r.fileId, r.nome)}</span>
              ))}
            </span>
          ) : undefined,
        }))}
      />
    </>
  );
}
