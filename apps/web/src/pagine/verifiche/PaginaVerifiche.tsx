import { dataLocale, STATI_VERIFICA, type VerificaInterna } from '@haccp/shared';
import {
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Selezione,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryChecklistVerifica, queryVerifiche, useVerifiche } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/verifiche');
const data = (giorno: string) => giorno.split('-').reverse().join('/');

type Stato = VerificaInterna['stato'];
const TONO: Record<Stato, Tono> = {
  pianificata: 'info',
  completata: 'successo',
  annullata: 'neutro',
};

/** Un audit da pianificare, nel pannello laterale (F-270). */
function Pianifica({
  tenantId,
  sedeId,
  onChiudi,
  onPianificato,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onPianificato: () => void;
}) {
  const { t } = useTranslation('verifiche');
  const checklist = useQuery(queryChecklistVerifica(tenantId));
  const op = useVerifiche(tenantId, sedeId);
  const [checklistId, setChecklistId] = useState('');
  const [quando, setQuando] = useState(dataLocale(new Date()));
  const [auditore, setAuditore] = useState('');
  const [tentato, setTentato] = useState(false);
  const senzaChecklist = tentato && !checklistId;
  function invia() {
    setTentato(true);
    if (!checklistId || !quando) return;
    op.pianifica.mutate(
      { checklistId, pianificataIl: quando, auditore: auditore.trim() || null },
      { onSuccess: onPianificato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('pianifica')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={op.pianifica.isPending}
      avviso={op.pianifica.error ? <AvvisoErrore errore={op.pianifica.error} /> : null}
    >
      {checklist.data?.checklist.length === 0 ? (
        <p className="text-sm text-neutro-600">{t('nessunaChecklist')}</p>
      ) : null}
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          <span className="font-medium md:text-sm">{t('checklist')}</span>
          <select
            data-autofocus=""
            className={classiControllo(senzaChecklist)}
            aria-invalid={senzaChecklist ? true : undefined}
            aria-describedby={senzaChecklist ? 'audit-senza-checklist' : undefined}
            value={checklistId}
            onChange={(e) => {
              setChecklistId(e.target.value);
            }}
          >
            <option value="">{t('scegli')}</option>
            {checklist.data?.checklist.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        {senzaChecklist ? (
          <p id="audit-senza-checklist" className="text-sm font-medium text-tono-critico">
            {t('scegliChecklist')}
          </p>
        ) : null}
      </div>
      <Campo
        className="sm:max-w-xs"
        etichetta={t('pianificataIl')}
        type="date"
        value={quando}
        errori={tentato && !quando ? [t('indicaData')] : undefined}
        onChange={(e) => {
          setQuando(e.target.value);
        }}
      />
      <Campo
        etichetta={t('auditore')}
        value={auditore}
        maxLength={120}
        onChange={(e) => {
          setAuditore(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/**
 * F-098: audit interni della sede corrente (funzione Pro). F-270: tabella a tutta larghezza,
 * ricerca e stato nella barra; «Pianifica un audit» apre il pannello laterale.
 */
export function PaginaVerifiche() {
  const { t } = useTranslation('verifiche');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const stato = STATI_VERIFICA.find((s) => s === filtri.stato) ?? '';
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const incluso = contesto.data?.funzioni.includes('audit_interni') ?? false;
  const elenco = useQuery({
    ...queryVerifiche(tenantId, sede?.id ?? ''),
    enabled: incluso && sede !== undefined,
  });
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  const [nuovo, setNuovo] = useState(false);
  const [pianificato, setPianificato] = useState(false);

  const tutte = elenco.data?.verifiche;
  const voci = tutte?.filter(
    (v) => (!stato || v.stato === stato) && contiene(filtri.cerca, [v.titolo, v.auditore]),
  );
  const audit = (v: VerificaInterna) => ({
    to: '/t/$tenantId/verifiche/$verificaId' as const,
    params: { tenantId, verificaId: v.id },
  });
  const nomeDi = (v: VerificaInterna) =>
    t('apri', { titolo: v.titolo, data: data(v.pianificataIl) });
  const etichettaStato = (v: VerificaInterna) => (
    <Badge tono={TONO[v.stato]} className="self-start">
      {t(`stati.${v.stato}`)}
    </Badge>
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          incluso && scrive && sede ? (
            <Pulsante
              onClick={() => {
                setPianificato(false);
                setNuovo(true);
              }}
            >
              <CalendarPlus aria-hidden="true" className="size-4" />
              {t('pianifica')}
            </Pulsante>
          ) : null
        }
      />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {tutte && tutte.length > 0 ? (
        <BarraStrumenti
          ricerca={{
            etichetta: t('cerca'),
            valore: filtri.cerca,
            onCambia: (cerca) => {
              filtri.cambia({ cerca });
            },
          }}
          filtri={
            <FiltroBarra etichetta={t('filtroStato')}>
              <Selezione
                value={stato}
                onChange={(e) => {
                  filtri.cambia({ stato: e.target.value });
                }}
              >
                <option value="">{t('tuttiStati')}</option>
                {STATI_VERIFICA.map((s) => (
                  <option key={s} value={s}>
                    {t(`stati.${s}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
          }
          filtriAttivi={stato ? 1 : 0}
          onTogliFiltri={() => {
            filtri.cambia({ stato: '' });
          }}
        />
      ) : null}
      {pianificato ? <AvvisoOk>{t('pianificato')}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isLoading ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('cambiaFiltri')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(v) => v.id}
          colonne={[
            {
              id: 'titolo',
              titolo: t('colonne.audit'),
              cella: (v) => (
                <Link {...audit(v)} aria-label={nomeDi(v)} className={classeApriInTabella}>
                  {v.titolo}
                </Link>
              ),
            },
            {
              id: 'data',
              titolo: t('pianificataIl'),
              className: 'w-36 whitespace-nowrap tabular-nums',
              cella: (v) => data(v.pianificataIl),
            },
            {
              id: 'auditore',
              titolo: t('colonne.auditore'),
              className: 'w-56',
              cella: (v) => v.auditore ?? <CellaVuota />,
            },
            { id: 'stato', titolo: t('filtroStato'), className: 'w-36', cella: etichettaStato },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={t('voceElenco', { titolo: v.titolo, data: data(v.pianificataIl) })}
              stato={etichettaStato(v)}
              dati={[v.auditore]}
            />
          )}
          apri={(v, proprieta) => <Link {...audit(v)} aria-label={nomeDi(v)} {...proprieta} />}
          onApri={(v) => {
            void navigate(audit(v));
          }}
        />
      ) : null}
      {nuovo && sede ? (
        <Pianifica
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuovo(false);
          }}
          onPianificato={() => {
            setNuovo(false);
            setPianificato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
