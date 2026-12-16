import { TIPI_PUNTO_CRITICO, type Fase, type Pericolo, type PuntoCritico } from '@haccp/shared';
import { AreaTesto, classiControllo, ElencoRighe, Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuntiCritici } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { RigaDettaglio, VuotoDettaglio } from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { ANCORE, EsitoScheda } from './comune.js';

const classeCampo = classiControllo();
const TESTI = ['limitiCritici', 'monitoraggio', 'azioniCorrettive', 'verifiche'] as const;

/**
 * Nuovo punto critico o modifica, nel pannello laterale (F-270): a sinistra che cosa è, a destra
 * limiti, monitoraggio, azioni e verifiche.
 */
function ModuloPuntoCritico({
  tenantId,
  versioneId,
  fasi,
  pericoli,
  punto,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  punto: PuntoCritico | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('puntiCritici');
  const operazioni = usePuntiCritici(tenantId, versioneId);
  const id = useId();
  const [faseId, setFaseId] = useState(punto?.faseId ?? '');
  const [pericoloId, setPericoloId] = useState(punto?.pericoloId ?? '');
  const [tipo, setTipo] = useState<(typeof TIPI_PUNTO_CRITICO)[number]>(punto?.tipo ?? 'CCP');
  const [codice, setCodice] = useState(punto?.codice ?? '');
  const [testi, setTesti] = useState<Record<(typeof TESTI)[number], string>>({
    limitiCritici: punto?.limitiCritici ?? '',
    monitoraggio: punto?.monitoraggio ?? '',
    azioniCorrettive: punto?.azioniCorrettive ?? '',
    verifiche: punto?.verifiche ?? '',
  });
  const [responsabile, setResponsabile] = useState(punto?.responsabile ?? '');
  const [tentato, setTentato] = useState(false);
  const valido = faseId !== '' && codice.trim() !== '';
  function invia() {
    setTentato(true);
    if (!valido) return;
    operazioni.salva.mutate(
      {
        ...(punto ? { id: punto.id } : {}),
        faseId,
        pericoloId: pericoloId || null,
        tipo,
        codice: codice.trim(),
        ...testi,
        responsabile,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={punto ? t('modificaDi', { codice: punto.codice }) : t('nuovo')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={punto ? t('salva') : t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={operazioni.salva.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {operazioni.salva.error ? <AvvisoErrore errore={operazioni.salva.error} /> : null}
        </>
      }
    >
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-fase`} className="font-medium md:text-sm">
              {t('fase')}
            </label>
            <select
              id={`${id}-fase`}
              className={classeCampo}
              value={faseId}
              aria-invalid={(tentato && faseId === '') || undefined}
              onChange={(e) => {
                setFaseId(e.target.value);
                setPericoloId('');
              }}
            >
              <option value="">{t('scegliFase')}</option>
              {fasi.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-pericolo`} className="font-medium md:text-sm">
              {t('pericolo')}
            </label>
            <select
              id={`${id}-pericolo`}
              className={classeCampo}
              value={pericoloId}
              onChange={(e) => {
                setPericoloId(e.target.value);
              }}
            >
              <option value="">{t('nessunPericolo')}</option>
              {pericoli
                .filter((p) => p.faseId === faseId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.descrizione}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-tipo`} className="font-medium md:text-sm">
              {t('tipo')}
            </label>
            <select
              id={`${id}-tipo`}
              className={classeCampo}
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as typeof tipo);
              }}
            >
              {TIPI_PUNTO_CRITICO.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </select>
          </div>
          <Campo
            etichetta={t('codice')}
            aiuto={t('aiutoCodice')}
            value={codice}
            maxLength={40}
            onChange={(e) => {
              setCodice(e.target.value);
            }}
          />
          <Campo
            etichetta={t('responsabile')}
            value={responsabile}
            maxLength={200}
            onChange={(e) => {
              setResponsabile(e.target.value);
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {TESTI.map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <label htmlFor={`${id}-${k}`} className="font-medium md:text-sm">
                {t(k)}
              </label>
              <AreaTesto
                id={`${id}-${k}`}
                rows={3}
                maxLength={2000}
                className="py-2"
                value={testi[k]}
                onChange={(e) => {
                  setTesti((x) => ({ ...x, [k]: e.target.value }));
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </PannelloModulo>
  );
}

/**
 * F-063: punti critici del piano (tipo scelto dal consulente) con i punti di controllo
 * operativi collegati per codice.
 */
export function PuntiCritici({
  tenantId,
  versioneId,
  fasi,
  pericoli,
  punti,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  punti: readonly PuntoCritico[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('puntiCritici');
  const operazioni = usePuntiCritici(tenantId, versioneId);
  const [modulo, setModulo] = useState<{ punto: PuntoCritico | null } | null>(null);
  const [daEliminare, setDaEliminare] = useState<PuntoCritico | null>(null);
  const [salvato, setSalvato] = useState(false);
  const nomeFase = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  const apri = (punto: PuntoCritico | null) => {
    setSalvato(false);
    setModulo({ punto });
  };
  return (
    <div id={ANCORE.puntiCritici} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('titolo')}
        Icona={ShieldAlert}
        conteggio={punti.length}
        inAttesa={false}
        collegamento={
          modificabile && fasi.length > 0 ? (
            <Pulsante
              variante="fantasma"
              aria-label={t('nuovo')}
              onClick={() => {
                apri(null);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovoBreve')}
            </Pulsante>
          ) : null
        }
      >
        {salvato ? <EsitoScheda>{t('salvato')}</EsitoScheda> : null}
        {punti.length === 0 ? <VuotoDettaglio>{t('nessuno')}</VuotoDettaglio> : null}
        <ElencoRighe className="divide-primario/10 empty:hidden">
          {punti.map((p) => (
            <RigaDettaglio
              key={p.id}
              titolo={t('intestazione', {
                tipo: t(`tipi.${p.tipo}`),
                codice: p.codice,
                fase: nomeFase(p.faseId),
              })}
              azioni={
                modificabile ? (
                  <AzioniRiga
                    nome={p.codice}
                    principali={[
                      {
                        id: 'modifica',
                        Icona: Pencil,
                        etichetta: t('modifica'),
                        nome: t('modificaDi', { codice: p.codice }),
                        onScegli: () => {
                          apri(p);
                        },
                      },
                      {
                        id: 'elimina',
                        Icona: Trash2,
                        etichetta: t('elimina'),
                        nome: t('eliminaDi', { codice: p.codice }),
                        onScegli: () => {
                          operazioni.elimina.reset();
                          setDaEliminare(p);
                        },
                      },
                    ]}
                  />
                ) : null
              }
            >
              {p.pericoloId ? (
                <span className="text-sm">
                  {t('perPericolo', {
                    pericolo: pericoli.find((x) => x.id === p.pericoloId)?.descrizione ?? '',
                  })}
                </span>
              ) : null}
              <dl className="grid gap-x-6 gap-y-2 text-sm empty:hidden sm:grid-cols-2">
                {[...TESTI, 'responsabile' as const].map((k) =>
                  p[k] ? (
                    <div key={k} className="min-w-0">
                      <dt className="text-xs font-medium text-neutro-600">{t(k)}</dt>
                      <dd className="[overflow-wrap:anywhere]">{p[k]}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
              <Link
                to="/t/$tenantId/impostazioni/punti-controllo"
                params={{ tenantId }}
                className="min-h-tocco content-center self-start text-sm font-medium text-accento underline md:min-h-8"
              >
                {t('collegati', { count: p.puntiCollegati })}
              </Link>
            </RigaDettaglio>
          ))}
        </ElencoRighe>
      </SchedaElenco>
      {modulo ? (
        <ModuloPuntoCritico
          tenantId={tenantId}
          versioneId={versioneId}
          fasi={fasi}
          pericoli={pericoli}
          punto={modulo.punto}
          onChiudi={() => {
            setModulo(null);
          }}
          onSalvato={() => {
            setModulo(null);
            setSalvato(true);
          }}
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaTitolo')}
          descrizione={daEliminare.codice}
          azione={t('confermaElimina', { codice: daEliminare.codice })}
          inCorso={operazioni.elimina.isPending}
          errore={operazioni.elimina.error}
          onChiudi={() => {
            setDaEliminare(null);
          }}
          onConferma={() => {
            operazioni.elimina.mutate(daEliminare.id, {
              onSuccess: () => {
                setDaEliminare(null);
              },
            });
          }}
        >
          <p>{t('eliminaSpiegazione')}</p>
        </PannelloConferma>
      ) : null}
    </div>
  );
}
