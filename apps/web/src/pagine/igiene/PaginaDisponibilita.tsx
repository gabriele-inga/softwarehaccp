import {
  dataLocale,
  MOTIVI_NON_DISPONIBILITA,
  RUOLI_IDONEITA,
  type DisponibilitaPersonale,
  type MotivoNonDisponibilita,
} from '@haccp/shared';
import {
  Avviso,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Trash2, UserCheck, UserX } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDisponibilita, queryMiaDisponibilita, useDisponibilita } from '../../api/igiene.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { AzioniRiga, PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AttesaElenco, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';

const rotta = getRouteApi('/t/$tenantId/personale/disponibilita');
const dataIt = (iso: string) => iso.split('-').reverse().join('/');
type Addetto = DisponibilitaPersonale['addetti'][number];
type Periodo = DisponibilitaPersonale['storico'][number];
/** Il pannello aperto da chi gestisce: uno alla volta. */
type Pannello =
  { tipo: 'addetto'; a: Addetto } | { tipo: 'cancella'; p: Periodo } | { tipo: 'conservazione' };

/**
 * F-220: disponibilità alla manipolazione (Reg. CE 852/2004, All. II, cap. VIII). Ognuno vede la
 * propria e può segnalare; Amministratore e Responsabile HACCP vedono e gestiscono quella degli
 * addetti. Nessun dato clinico: solo un motivo da elenco chiuso e le date. F-270: personale in
 * elenco con i moduli nel pannello, la propria disponibilità e la conservazione accanto.
 */
export function PaginaDisponibilita() {
  const { t } = useTranslation('igiene');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const ruolo = contesto.data?.ruolo;
  const gestore = ruolo !== undefined && (RUOLI_IDONEITA as readonly string[]).includes(ruolo);
  return (
    <ContenitorePagina larghezza={gestore ? 'piena' : 'stretta'}>
      <IntestazionePagina
        titolo={t('titolo')}
        azioni={
          <AzioniPagina
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('registro')}</p>
              </Aiuto>
            }
          />
        }
      />
      {/* Regola di igiene: resta in vista, non va nell'aiuto. */}
      <Avviso tono="attenzione">
        <p>{t('spiegazione')}</p>
      </Avviso>
      {gestore ? (
        <Gestione tenantId={tenantId} admin={ruolo === 'admin'} />
      ) : (
        <Mia tenantId={tenantId} />
      )}
    </ContenitorePagina>
  );
}

function Mia({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('igiene');
  const mia = useQuery(queryMiaDisponibilita(tenantId));
  const { segnala } = useDisponibilita(tenantId);
  const [conferma, setConferma] = useState(false);
  const m = mia.data;
  return (
    <Scheda role="region" aria-label={t('mia')}>
      <IntestazioneScheda titolo={t('mia')} />
      {mia.error ? <AvvisoErrore errore={mia.error} /> : null}
      {m && !m.addetto ? <p>{t('nonCollegato')}</p> : null}
      {m?.addetto && m.nonDisponibileDal ? (
        <p className="font-medium">
          {t('nonDisponibileDal', { data: dataIt(m.nonDisponibileDal) })}
        </p>
      ) : null}
      {m?.addetto && !m.nonDisponibileDal ? (
        <>
          <p>{t('disponibile')}</p>
          <p className="text-sm text-neutro-600">{t('segnalaAiuto')}</p>
          {conferma ? (
            <div className="flex flex-wrap gap-2">
              <span className="w-full font-medium">{t('confermaSegnala')}</span>
              <Pulsante
                onClick={() => {
                  segnala.mutate(undefined, {
                    onSettled: () => {
                      setConferma(false);
                    },
                  });
                }}
                disabled={segnala.isPending}
              >
                {t('conferma')}
              </Pulsante>
              <Pulsante
                variante="secondario"
                onClick={() => {
                  setConferma(false);
                }}
              >
                {t('annulla')}
              </Pulsante>
            </div>
          ) : (
            <Pulsante
              variante="secondario"
              className="self-start"
              onClick={() => {
                setConferma(true);
              }}
            >
              {t('segnala')}
            </Pulsante>
          )}
        </>
      ) : null}
      {segnala.error ? <AvvisoErrore errore={segnala.error} /> : null}
    </Scheda>
  );
}

function Gestione({ tenantId, admin }: { tenantId: string; admin: boolean }) {
  const { t } = useTranslation('igiene');
  const dati = useQuery(queryDisponibilita(tenantId));
  const { cancella } = useDisponibilita(tenantId);
  const [pannello, setPannello] = useState<Pannello | null>(null);
  const d = dati.data;
  const chiudi = () => {
    setPannello(null);
  };
  const azioneDi = (a: Addetto) =>
    a.inCorso ? t('disponibileDi', { nome: a.nome }) : t('segnaNonDisponibileDi', { nome: a.nome });
  const apri = (a: Addetto) => {
    setPannello({ tipo: 'addetto', a });
  };
  const stato = (a: Addetto) =>
    a.inCorso ? (
      <IndicatoreStato stato="attenzione" className="whitespace-normal">
        {`${t('stato.nonDisponibile', { data: dataIt(a.inCorso.dal) })} · ${t(`motivi.${a.inCorso.motivo}`)}${
          a.inCorso.segnalataDaAddetto ? ` (${t('segnalatoDallAddetto')})` : ''
        }`}
      </IndicatoreStato>
    ) : (
      <IndicatoreStato stato="ok">{t('stato.disponibile')}</IndicatoreStato>
    );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <section aria-label={t('personale')} className="flex flex-col gap-2">
          <div className="px-1">
            <h2 className="text-titolo-sezione">{t('personale')}</h2>
            <p className="text-sm font-medium">{t('riservato')}</p>
          </div>
          {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
          {dati.isPending ? <AttesaElenco /> : null}
          {d && d.addetti.length > 0 ? (
            <TabellaElenco
              etichetta={t('personale')}
              voci={d.addetti}
              chiave={(a) => a.addettoId}
              colonne={[
                {
                  id: 'nome',
                  titolo: t('colonne.addetto'),
                  className: 'w-64',
                  cella: (a) => <CellaNome nome={a.nome} />,
                },
                { id: 'stato', titolo: t('colonne.stato'), cella: stato },
              ]}
              riga={(a) => <ContenutoRiga nome={a.nome} stato={stato(a)} />}
              apri={(a, proprieta) => (
                <button
                  type="button"
                  aria-label={azioneDi(a)}
                  onClick={() => {
                    apri(a);
                  }}
                  {...proprieta}
                />
              )}
              onApri={apri}
              azioni={(a, forma) =>
                forma === 'righe' ? null : (
                  <AzioniRiga
                    nome={a.nome}
                    principali={[
                      {
                        id: 'disponibilita',
                        Icona: a.inCorso ? UserCheck : UserX,
                        etichetta: a.inCorso ? t('rientro') : t('segnaNonDisponibile'),
                        nome: azioneDi(a),
                        onScegli: () => {
                          apri(a);
                        },
                      },
                    ]}
                  />
                )
              }
            />
          ) : null}
        </section>
        <Scheda role="region" aria-label={t('storico')}>
          <IntestazioneScheda titolo={t('storico')} />
          {d?.storico.length === 0 ? (
            <p className="text-neutro-600">{t('nessunoStorico')}</p>
          ) : null}
          <ul className="-mx-4 flex flex-col divide-y divide-primario/10 empty:hidden">
            {d?.storico.map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-1 pr-2 pl-4">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span>
                    {t('periodo', {
                      nome: p.addetto,
                      dal: dataIt(p.dal),
                      al: p.al ? dataIt(p.al) : '',
                    })}{' '}
                    · {t(`motivi.${p.motivo}`)}
                  </span>
                  {p.daCancellare ? (
                    <span className="text-sm font-medium text-tono-attenzione">
                      {t('daCancellare')}
                    </span>
                  ) : null}
                </span>
                <PulsanteAzione
                  azione={{
                    id: 'cancella',
                    Icona: Trash2,
                    etichetta: t('cancella'),
                    nome: t('cancellaDi', { nome: p.addetto }),
                    onScegli: () => {
                      cancella.reset();
                      setPannello({ tipo: 'cancella', p });
                    },
                  }}
                />
              </li>
            ))}
          </ul>
        </Scheda>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Mia tenantId={tenantId} />
        {d ? (
          <Scheda role="region" aria-label={t('conservazione')}>
            <IntestazioneScheda titolo={t('conservazione')} />
            <p className="font-medium">
              {d.impostazioni.conservazioneGiorni === null
                ? t('nessunaConservazione')
                : t('conservazioneValore', { n: d.impostazioni.conservazioneGiorni })}
            </p>
            <p className="text-sm text-neutro-600">{t('conservazioneAiuto')}</p>
            {admin ? (
              <Pulsante
                variante="secondario"
                className="self-start"
                onClick={() => {
                  setPannello({ tipo: 'conservazione' });
                }}
              >
                {t('modificaConservazione')}
              </Pulsante>
            ) : null}
          </Scheda>
        ) : null}
      </div>
      {pannello?.tipo === 'addetto' ? (
        <ModuloDisponibilita
          tenantId={tenantId}
          a={pannello.a}
          titolo={azioneDi(pannello.a)}
          onChiudi={chiudi}
        />
      ) : null}
      {pannello?.tipo === 'conservazione' && d ? (
        <ModuloConservazione
          tenantId={tenantId}
          attuale={d.impostazioni.conservazioneGiorni}
          onChiudi={chiudi}
        />
      ) : null}
      {pannello?.tipo === 'cancella' ? (
        <PannelloConferma
          titolo={t('cancellaPeriodo')}
          descrizione={pannello.p.addetto}
          azione={t('cancella')}
          inCorso={cancella.isPending}
          errore={cancella.error}
          onChiudi={chiudi}
          onConferma={() => {
            cancella.mutate(pannello.p.id, { onSuccess: chiudi });
          }}
        >
          <p>
            {t('confermaCancella', {
              dal: dataIt(pannello.p.dal),
              al: pannello.p.al ? dataIt(pannello.p.al) : '',
            })}
          </p>
        </PannelloConferma>
      ) : null}
    </div>
  );
}

/** Segna un addetto non disponibile, oppure di nuovo disponibile se lo era già. */
function ModuloDisponibilita({
  tenantId,
  a,
  titolo,
  onChiudi,
}: {
  tenantId: string;
  a: Addetto;
  titolo: string;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('igiene');
  const id = useId();
  const { segna, chiudi } = useDisponibilita(tenantId);
  const oggi = dataLocale(new Date());
  const [motivo, setMotivo] = useState<MotivoNonDisponibilita>('sintomi_segnalati');
  const [data, setData] = useState(oggi);
  const p = a.inCorso;
  const errore = segna.error ?? chiudi.error;
  return (
    <PannelloModulo
      titolo={titolo}
      onChiudi={onChiudi}
      onInvia={() => {
        if (p) chiudi.mutate({ id: p.id, al: data }, { onSuccess: onChiudi });
        else segna.mutate({ addettoId: a.addettoId, motivo, dal: data }, { onSuccess: onChiudi });
      }}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={segna.isPending || chiudi.isPending}
      avviso={errore ? <AvvisoErrore errore={errore} /> : null}
    >
      {p ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-motivo`} className="font-medium md:text-sm">
            {t('motivo')}
          </label>
          <Selezione
            id={`${id}-motivo`}
            value={motivo}
            onChange={(e) => {
              const m = MOTIVI_NON_DISPONIBILITA.find((x) => x === e.target.value);
              if (m) setMotivo(m);
            }}
          >
            {MOTIVI_NON_DISPONIBILITA.map((m) => (
              <option key={m} value={m}>
                {t(`motivi.${m}`)}
              </option>
            ))}
          </Selezione>
        </div>
      )}
      <Campo
        className="sm:max-w-xs"
        etichetta={p ? t('al') : t('dal')}
        type="date"
        max={oggi}
        value={data}
        onChange={(e) => {
          setData(e.target.value);
        }}
      />
      <p className="text-sm text-neutro-600">{t('riservato')}</p>
    </PannelloModulo>
  );
}

function ModuloConservazione({
  tenantId,
  attuale,
  onChiudi,
}: {
  tenantId: string;
  attuale: number | null;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('igiene');
  const { conservazione } = useDisponibilita(tenantId);
  const [giorni, setGiorni] = useState(attuale === null ? '' : String(attuale));
  // F-408: giorni letti con il lettore unico dei numeri, motivo sotto il campo.
  const giorniLetto = useNumeri().leggi(giorni, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 3650,
  });
  return (
    <PannelloModulo
      titolo={t('conservazione')}
      descrizione={t('conservazioneAiuto')}
      onChiudi={onChiudi}
      onInvia={() => {
        if (giorniLetto.errore) return;
        conservazione.mutate(giorniLetto.valore, { onSuccess: onChiudi });
      }}
      azione={t('salvaConservazione')}
      azioneInCorso={t('salvataggio')}
      inCorso={conservazione.isPending}
      avviso={conservazione.error ? <AvvisoErrore errore={conservazione.error} /> : null}
    >
      <Campo
        className="sm:max-w-xs"
        etichetta={t('conservazioneGiorni')}
        type="number"
        min={1}
        max={3650}
        value={giorni}
        errori={giorniLetto.errore ? [giorniLetto.errore] : undefined}
        onChange={(e) => {
          setGiorni(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
