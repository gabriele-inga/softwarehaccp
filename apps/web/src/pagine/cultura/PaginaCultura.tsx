import {
  CHECKLIST_CULTURA_ESEMPIO,
  COMPONENTI_CULTURA,
  COMPONENTI_QUESTIONARIO,
  LINK_CULTURA,
  RUOLI,
  TIPI_EVIDENZA_ESEMPIO,
  type ComponenteCultura,
  type Comunicazione,
  type MedieQuestionario,
  type PaginaCultura as DatiPagina,
  type Ruolo,
  type Segnalazione,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCultura, useCultura } from '../../api/cultura.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { useChecklistVerifica } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/cultura');
const classeCampo = classiControllo();
const oggi = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const dataOra = (iso: string) => dataIt(iso.slice(0, 10));

type Mutazioni = ReturnType<typeof useCultura>;

/** Modulo aperto nel pannello laterale (F-270). */
type Modulo = 'comunicazione' | 'segnalazione' | 'evidenza';

function Sezione({
  titolo,
  aiuto,
  azione,
  children,
}: {
  titolo: string;
  /** F-270: spiegazione della sezione, dietro il «?» accanto al titolo. */
  aiuto?: string;
  /** «Nuova …» della sezione. */
  azione?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Scheda className="gap-2">
      <div className="-my-1 flex min-h-tocco flex-wrap items-center gap-x-1 md:min-h-controllo">
        <h2 className="text-titolo-sezione">{titolo}</h2>
        {aiuto ? (
          <Aiuto argomento={titolo}>
            <p>{aiuto}</p>
          </Aiuto>
        ) : null}
        {azione ? <span className="ml-auto">{azione}</span> : null}
      </div>
      {children}
    </Scheda>
  );
}

function PulsanteNuovo({ testo, onClick }: { testo: string; onClick: () => void }) {
  return (
    <Pulsante variante="secondario" onClick={onClick}>
      <Plus aria-hidden="true" className="size-4" />
      {testo}
    </Pulsante>
  );
}

function SezionePiano({ tenantId, dati, m }: { tenantId: string; dati: DatiPagina; m: Mutazioni }) {
  const { t } = useTranslation('cultura');
  return (
    <Sezione titolo={t('piano')} aiuto={t('pianoAiuto')}>
      {dati.piani.length === 0 ? <p className="text-neutro-600">{t('nessunPiano')}</p> : null}
      <ul className="flex flex-col gap-2">
        {dati.piani.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-col">
              <span className="font-medium">{p.titolo}</span>
              <span className="text-sm text-neutro-600">
                {p.conSezione ? t('conSezione') : t('senzaSezione')}
              </span>
            </span>
            <span className="flex flex-wrap gap-2">
              {!p.conSezione && p.bozzaId && dati.gestione ? (
                <Pulsante
                  variante="secondario"
                  disabled={m.sezionePiano.isPending}
                  onClick={() => {
                    if (p.bozzaId) m.sezionePiano.mutate(p.bozzaId);
                  }}
                >
                  {t('aggiungiSezione')}
                </Pulsante>
              ) : null}
              <Pulsante asChild variante="fantasma">
                <Link to="/t/$tenantId/piano/$pianoId" params={{ tenantId, pianoId: p.id }}>
                  {t('apriPiano')}
                </Link>
              </Pulsante>
            </span>
            {!p.conSezione && !p.bozzaId && dati.gestione ? (
              <p className="w-full text-sm text-neutro-600">{t('serveBozza')}</p>
            ) : null}
          </li>
        ))}
      </ul>
      {m.sezionePiano.error ? <AvvisoErrore errore={m.sezionePiano.error} /> : null}
    </Sezione>
  );
}

function Riepilogo({ dati }: { dati: DatiPagina }) {
  const { t } = useTranslation('cultura');
  const valore = (v: number | string | null) =>
    v === null ? t('nessunDato') : typeof v === 'number' ? String(v) : dataIt(v);
  return (
    <Sezione titolo={t('riepilogo')} aiuto={t('riepilogoAiuto')}>
      <ul className="flex flex-col divide-y divide-bordo">
        {dati.riepilogo.map((p) => (
          <li key={p.chiave} className="flex flex-col gap-1 py-2">
            <span className="font-medium">
              {t(`punti.${p.chiave}` as 'punti.impegno')}{' '}
              <span className="text-sm font-normal text-neutro-600">({p.riferimento})</span>
            </span>
            <span className="text-sm">
              {p.evidenze === 0
                ? t('nessunaEvidenza')
                : [
                    t('evidenzeN', { count: p.evidenze }),
                    p.ultimaEvidenzaIl ? t('ultimaIl', { data: dataIt(p.ultimaEvidenzaIl) }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
            {p.indicatori.length > 0 ? (
              <span className="text-sm text-neutro-600">
                {p.indicatori
                  .map((i) => `${t(`indicatori.${i.chiave}`)}: ${valore(i.valore)}`)
                  .join(' · ')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </Sezione>
  );
}

function VoceComunicazione({
  tenantId,
  c,
  gestione,
  m,
}: {
  tenantId: string;
  c: Comunicazione;
  gestione: boolean;
  m: Mutazioni;
}) {
  const { t } = useTranslation('cultura');
  return (
    <li className="flex flex-col gap-1 py-2">
      <span className="font-medium">{c.titolo}</span>
      <p className="whitespace-pre-line">{c.testo}</p>
      <span className="text-sm text-neutro-600">
        {[
          t('pubblicataDa', { nome: c.pubblicataDa ?? '', data: dataOra(c.pubblicataIl) }),
          c.destinatariRuoli.length === 0
            ? t('tutti')
            : c.destinatariRuoli.map((r) => t(`ruoli.${r}`)).join(', '),
        ].join(' · ')}
      </span>
      {c.allegati.map((f, i) => (
        <LinkAllegato key={f} tenantId={tenantId} fileId={f} testo={t('allegato', { n: i + 1 })} />
      ))}
      {c.presaVisione ? (
        <span className="flex flex-wrap items-center gap-2">
          <Badge tono="info">{t('presaVisioneRichiesta')}</Badge>
          {c.lettaIl ? (
            <span className="text-sm">{t('lettaIl', { data: dataOra(c.lettaIl) })}</span>
          ) : (
            <Pulsante
              variante="secondario"
              disabled={m.presaVisione.isPending}
              onClick={() => {
                m.presaVisione.mutate(c.id);
              }}
            >
              {t('hoLetto')}
            </Pulsante>
          )}
        </span>
      ) : null}
      {gestione && c.presaVisione ? (
        <span className="text-sm text-neutro-600">
          {c.letture.length === 0
            ? t('nessunaLettura')
            : `${t('letture', { count: c.letture.length })}: ${c.letture
                .map((l) => `${l.nome} (${dataOra(l.lettaIl)})`)
                .join(', ')}`}
        </span>
      ) : null}
    </li>
  );
}

function ErroreCampo({ id }: { id: string }) {
  const { t } = useTranslation('cultura');
  return (
    <p id={id} className="text-sm font-medium text-tono-critico">
      {t('obbligatorio')}
    </p>
  );
}

function NuovaComunicazione({
  tenantId,
  sedeId,
  m,
  onChiudi,
  onFatto,
}: {
  tenantId: string;
  sedeId: string;
  m: Mutazioni;
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('cultura');
  const id = useId();
  const [tentato, setTentato] = useState(false);
  const [titolo, setTitolo] = useState('');
  const [testo, setTesto] = useState('');
  const [ruoli, setRuoli] = useState<Ruolo[]>([]);
  const [presaVisione, setPresaVisione] = useState(false);
  const [notifica, setNotifica] = useState(false);
  const [allegati, setAllegati] = useState<string[]>([]);
  const invia = () => {
    setTentato(true);
    if (!titolo.trim() || !testo.trim()) return;
    m.nuovaComunicazione.mutate(
      { titolo, testo, destinatariRuoli: ruoli, presaVisione, notifica, allegati },
      { onSuccess: onFatto },
    );
  };
  return (
    <PannelloModulo
      titolo={t('nuovaComunicazione')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('pubblica')}
      azioneInCorso={t('salvataggio')}
      inCorso={m.nuovaComunicazione.isPending}
      avviso={
        m.nuovaComunicazione.error ? <AvvisoErrore errore={m.nuovaComunicazione.error} /> : null
      }
    >
      <Campo
        etichetta={t('titoloComunicazione')}
        value={titolo}
        maxLength={160}
        required
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-testo`} className="font-medium md:text-sm">
          {t('testoComunicazione')}
        </label>
        <AreaTesto
          id={`${id}-testo`}
          value={testo}
          maxLength={4000}
          required
          errore={tentato && !testo.trim()}
          aria-describedby={tentato && !testo.trim() ? `${id}-errore` : undefined}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        {tentato && !testo.trim() ? <ErroreCampo id={`${id}-errore`} /> : null}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium md:text-sm">{t('destinatari')}</legend>
        <p className="text-sm text-neutro-600">{t('destinatariAiuto')}</p>
        {RUOLI.map((r) => (
          <label key={r} className="flex min-h-tocco items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={ruoli.includes(r)}
              onChange={(e) => {
                setRuoli(e.target.checked ? [...ruoli, r] : ruoli.filter((x) => x !== r));
              }}
            />
            {t(`ruoli.${r}`)}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-tocco items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={presaVisione}
          onChange={(e) => {
            setPresaVisione(e.target.checked);
          }}
        />
        {t('chiediPresaVisione')}
      </label>
      <label className="flex min-h-tocco items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={notifica}
          onChange={(e) => {
            setNotifica(e.target.checked);
          }}
        />
        {t('notificaDestinatari')}
      </label>
      <CampoAllegato
        tenantId={tenantId}
        sedeId={sedeId}
        etichetta={t('allegati')}
        valore={allegati}
        onValore={setAllegati}
        funzionalita="piano"
      />
    </PannelloModulo>
  );
}

function VoceSegnalazione({
  tenantId,
  s,
  gestione,
  m,
}: {
  tenantId: string;
  s: Segnalazione;
  gestione: boolean;
  m: Mutazioni;
}) {
  const { t } = useTranslation('cultura');
  const [nota, setNota] = useState('');
  const g = m.gestisciSegnalazione;
  return (
    <li className="flex flex-col gap-2 py-2">
      <p className="whitespace-pre-line">{s.testo}</p>
      <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
        <Badge tono={s.stato === 'aperta' ? 'attenzione' : 'neutro'}>{t(`stati.${s.stato}`)}</Badge>
        {[
          t('inviataIl', { data: dataOra(s.creataIl) }),
          s.autore ? t('daNome', { nome: s.autore }) : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </span>
      {s.notaGestione ? <p className="text-sm">{s.notaGestione}</p> : null}
      {s.ncId ? (
        <Link
          to="/t/$tenantId/nc/$ncId"
          params={{ tenantId, ncId: s.ncId }}
          className="min-h-tocco content-center self-start text-sm font-medium text-primario underline"
        >
          {t('vediNc')}
        </Link>
      ) : null}
      {gestione && s.stato === 'aperta' ? (
        <div className="flex flex-col gap-2">
          <Campo
            etichetta={t('nota')}
            value={nota}
            maxLength={2000}
            onChange={(e) => {
              setNota(e.target.value);
            }}
          />
          <span className="flex flex-wrap gap-2">
            <Pulsante
              variante="secondario"
              disabled={g.isPending}
              onClick={() => {
                g.mutate({ id: s.id, azione: 'gestita', nota });
              }}
            >
              {t('segnaGestita')}
            </Pulsante>
            <Pulsante
              variante="secondario"
              disabled={g.isPending}
              onClick={() => {
                g.mutate({ id: s.id, azione: 'nc' });
              }}
            >
              {t('apriNc')}
            </Pulsante>
          </span>
        </div>
      ) : null}
    </li>
  );
}

function NuovaSegnalazione({
  m,
  onChiudi,
  onFatto,
}: {
  m: Mutazioni;
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('cultura');
  const id = useId();
  const [testo, setTesto] = useState('');
  const [tentato, setTentato] = useState(false);
  const manca = tentato && !testo.trim();
  return (
    <PannelloModulo
      titolo={t('apriSegnalazione')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (testo.trim()) m.nuovaSegnalazione.mutate({ testo }, { onSuccess: onFatto });
      }}
      azione={t('invia')}
      azioneInCorso={t('salvataggio')}
      inCorso={m.nuovaSegnalazione.isPending}
      avviso={
        m.nuovaSegnalazione.error ? <AvvisoErrore errore={m.nuovaSegnalazione.error} /> : null
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-segnala`} className="font-medium md:text-sm">
          {t('nuovaSegnalazione')}
        </label>
        <AreaTesto
          id={`${id}-segnala`}
          value={testo}
          maxLength={4000}
          errore={manca}
          aria-describedby={manca ? `${id}-errore` : undefined}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        {manca ? <ErroreCampo id={`${id}-errore`} /> : null}
      </div>
      <p className="text-sm text-neutro-600">{t('segnalazioniAiuto')}</p>
    </PannelloModulo>
  );
}

function Segnalazioni({
  tenantId,
  dati,
  m,
  onNuova,
}: {
  tenantId: string;
  dati: DatiPagina;
  m: Mutazioni;
  onNuova: () => void;
}) {
  const { t } = useTranslation('cultura');
  return (
    <Sezione
      titolo={t('segnalazioni')}
      aiuto={t('segnalazioniAiuto')}
      azione={
        dati.segnala ? <PulsanteNuovo testo={t('apriSegnalazione')} onClick={onNuova} /> : null
      }
    >
      {dati.segnalazioni.length === 0 ? (
        <p className="text-neutro-600">{t('nessunaSegnalazione')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-bordo">
          {dati.segnalazioni.map((s) => (
            <VoceSegnalazione key={s.id} tenantId={tenantId} s={s} gestione={dati.gestione} m={m} />
          ))}
        </ul>
      )}
      {m.gestisciSegnalazione.error ? <AvvisoErrore errore={m.gestisciSegnalazione.error} /> : null}
    </Sezione>
  );
}

function NuovaEvidenza({
  tenantId,
  sedeId,
  questionario,
  m,
  onChiudi,
  onFatto,
}: {
  tenantId: string;
  sedeId: string;
  questionario: boolean;
  m: Mutazioni;
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('cultura');
  const id = useId();
  const [tentato, setTentato] = useState(false);
  const [data, setData] = useState(oggi());
  const [componente, setComponente] = useState<ComponenteCultura>('comunicazione');
  const [tipo, setTipo] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [partecipanti, setPartecipanti] = useState('');
  const [allegati, setAllegati] = useState<string[]>([]);
  const [medie, setMedie] = useState<Record<string, string>>({});
  const numeri = useNumeri();
  const medieLette = Object.fromEntries(
    Object.entries(medie).map(([k, v]) => [
      k,
      numeri.leggi(v, { decimali: 2, negativi: false, massimo: 5 }),
    ]),
  );
  const medieValide = Object.values(medieLette).every((l) => !l.errore);
  const valoriMedie = Object.fromEntries(
    Object.entries(medieLette).flatMap(([k, l]) => (l.valore === null ? [] : [[k, l.valore]])),
  ) as MedieQuestionario;
  const obbligatorio = (v: string) => (tentato && !v.trim() ? [t('obbligatorio')] : undefined);
  const invia = () => {
    setTentato(true);
    if (!tipo.trim() || !descrizione.trim() || !data || (questionario && !medieValide)) return;
    m.nuovaEvidenza.mutate(
      {
        data,
        componente,
        tipo,
        descrizione,
        partecipanti,
        allegati,
        medie: questionario && Object.keys(valoriMedie).length > 0 ? valoriMedie : null,
      },
      { onSuccess: onFatto },
    );
  };
  return (
    <PannelloModulo
      titolo={t('nuovaEvidenza')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('registra')}
      azioneInCorso={t('salvataggio')}
      inCorso={m.nuovaEvidenza.isPending}
      avviso={m.nuovaEvidenza.error ? <AvvisoErrore errore={m.nuovaEvidenza.error} /> : null}
    >
      <Campo
        className="sm:max-w-xs"
        etichetta={t('data')}
        errori={obbligatorio(data)}
        type="date"
        value={data}
        max={oggi()}
        required
        onChange={(e) => {
          setData(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-componente`} className="font-medium md:text-sm">
          {t('componente')}
        </label>
        <select
          id={`${id}-componente`}
          className={classeCampo}
          value={componente}
          onChange={(e) => {
            setComponente(e.target.value as ComponenteCultura);
          }}
        >
          {COMPONENTI_CULTURA.map((c) => (
            <option key={c} value={c}>
              {t(`componenti.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('tipo')}
        aiuto={t('tipoAiuto')}
        errori={obbligatorio(tipo)}
        value={tipo}
        maxLength={160}
        required
        list={`${id}-tipi`}
        onChange={(e) => {
          setTipo(e.target.value);
          const esempio = TIPI_EVIDENZA_ESEMPIO.find((x) => x.tipo === e.target.value);
          if (esempio) setComponente(esempio.componente);
        }}
      />
      <datalist id={`${id}-tipi`}>
        {TIPI_EVIDENZA_ESEMPIO.map((x) => (
          <option key={x.tipo} value={x.tipo} label={t('esempio')} />
        ))}
      </datalist>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-descrizione`} className="font-medium md:text-sm">
          {t('descrizione')}
        </label>
        <AreaTesto
          id={`${id}-descrizione`}
          value={descrizione}
          maxLength={4000}
          required
          errore={tentato && !descrizione.trim()}
          aria-describedby={tentato && !descrizione.trim() ? `${id}-errore` : undefined}
          onChange={(e) => {
            setDescrizione(e.target.value);
          }}
        />
        {tentato && !descrizione.trim() ? <ErroreCampo id={`${id}-errore`} /> : null}
      </div>
      <Campo
        etichetta={t('partecipanti')}
        value={partecipanti}
        maxLength={1000}
        onChange={(e) => {
          setPartecipanti(e.target.value);
        }}
      />
      {questionario ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="font-medium md:text-sm">{t('medie')}</legend>
          <p className="text-sm text-neutro-600">{t('medieAiuto')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {COMPONENTI_QUESTIONARIO.map((c) => (
              <Campo
                key={c}
                etichetta={t('mediaDi', { componente: t(`componenti.${c}`) })}
                inputMode="decimal"
                value={medie[c] ?? ''}
                maxLength={5}
                errori={medieLette[c]?.errore ? [medieLette[c].errore] : undefined}
                onChange={(e) => {
                  setMedie({ ...medie, [c]: e.target.value });
                }}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
      <CampoAllegato
        tenantId={tenantId}
        sedeId={sedeId}
        etichetta={t('allegati')}
        valore={allegati}
        onValore={setAllegati}
        funzionalita="piano"
      />
    </PannelloModulo>
  );
}

function Evidenze({
  tenantId,
  dati,
  m,
  onNuova,
}: {
  tenantId: string;
  dati: DatiPagina;
  m: Mutazioni;
  onNuova: () => void;
}) {
  const { t } = useTranslation('cultura');
  /** F-270: evidenza di cui si è chiesta l'eliminazione, da confermare nel pannello. */
  const [daEliminare, setDaEliminare] = useState<DatiPagina['evidenze'][number] | null>(null);
  return (
    <Sezione
      titolo={t('evidenze')}
      aiuto={t('evidenzeAiuto')}
      azione={dati.gestione ? <PulsanteNuovo testo={t('nuovaEvidenza')} onClick={onNuova} /> : null}
    >
      {dati.evidenze.length === 0 ? (
        <p className="text-neutro-600">{t('nessunaEvidenzaElenco')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-bordo">
          {dati.evidenze.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 py-2">
              <span className="font-medium">{e.tipo}</span>
              <span className="text-sm text-neutro-600">
                {[dataIt(e.data), t(`componenti.${e.componente}`), e.registratoDa]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <p className="whitespace-pre-line">{e.descrizione}</p>
              {e.partecipanti ? <p className="text-sm">{e.partecipanti}</p> : null}
              {e.medie ? (
                <p className="text-sm">
                  {Object.entries(e.medie)
                    .map(([c, v]) => `${t(`componenti.${c as ComponenteCultura}`)}: ${String(v)}`)
                    .join(' · ')}
                </p>
              ) : null}
              {e.allegati.map((f, i) => (
                <LinkAllegato
                  key={f}
                  tenantId={tenantId}
                  fileId={f}
                  testo={t('allegato', { n: i + 1 })}
                />
              ))}
              {dati.gestione ? (
                <Pulsante
                  variante="fantasma"
                  className="-ml-3 self-start"
                  aria-label={t('eliminaDi', { tipo: e.tipo, data: dataIt(e.data) })}
                  onClick={() => {
                    m.eliminaEvidenza.reset();
                    setDaEliminare(e);
                  }}
                >
                  {t('elimina')}
                </Pulsante>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaTitolo')}
          descrizione={`${daEliminare.tipo} · ${dataIt(daEliminare.data)}`}
          azione={t('elimina')}
          inCorso={m.eliminaEvidenza.isPending}
          errore={m.eliminaEvidenza.error}
          onChiudi={() => {
            setDaEliminare(null);
          }}
          onConferma={() => {
            m.eliminaEvidenza.mutate(daEliminare.id, {
              onSuccess: () => {
                setDaEliminare(null);
              },
            });
          }}
        >
          <p>{t('confermaElimina')}</p>
        </PannelloConferma>
      ) : null}
    </Sezione>
  );
}

function Verifiche({ tenantId, gestione }: { tenantId: string; gestione: boolean }) {
  const { t } = useTranslation('cultura');
  const contesto = useQuery(queryContesto(tenantId));
  const incluse = contesto.data?.funzioni.includes('audit_interni') ?? false;
  const { crea } = useChecklistVerifica(tenantId);
  return (
    <Sezione titolo={t('verifiche')} aiuto={t('verificheAiuto')}>
      {!incluse ? <p className="text-neutro-600">{t('verificheNonIncluse')}</p> : null}
      {incluse && gestione ? (
        <Pulsante
          variante="secondario"
          className="self-start"
          disabled={crea.isPending || crea.isSuccess}
          onClick={() => {
            crea.mutate({
              ...CHECKLIST_CULTURA_ESEMPIO,
              voci: CHECKLIST_CULTURA_ESEMPIO.voci.map((v) => ({ ...v })),
            });
          }}
        >
          {t('creaChecklist')}
        </Pulsante>
      ) : null}
      {crea.isSuccess ? (
        <Avviso tono="successo" role="status">
          <p>{t('checklistCreata')}</p>
        </Avviso>
      ) : null}
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    </Sezione>
  );
}

function Impostazioni({ dati, m }: { dati: DatiPagina; m: Mutazioni }) {
  const { t } = useTranslation('cultura');
  const attivo = dati.impostazioni.questionarioAttivo;
  return (
    <Sezione titolo={t('impostazioni')}>
      <h3 className="font-medium">{t('questionario')}</h3>
      <p className="text-sm text-neutro-600">{t('questionarioAiuto')}</p>
      <span className="flex flex-wrap items-center gap-2">
        <Badge tono={attivo ? 'info' : 'neutro'}>
          {attivo ? t('questionarioAttivo') : t('questionarioSpento')}
        </Badge>
        <Pulsante
          variante="secondario"
          disabled={m.impostazioni.isPending}
          onClick={() => {
            m.impostazioni.mutate({ questionarioAttivo: !attivo });
          }}
        >
          {attivo ? t('disattiva') : t('attiva')}
        </Pulsante>
      </span>
      {m.impostazioni.error ? <AvvisoErrore errore={m.impostazioni.error} /> : null}
    </Sezione>
  );
}

function Contenuto({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('cultura');
  const pagina = useQuery(queryCultura(tenantId, sedeId));
  const m = useCultura(tenantId, sedeId);
  const [modulo, setModulo] = useState<Modulo | null>(null);
  const [fatto, setFatto] = useState<Modulo | null>(null);
  const apri = (quale: Modulo) => () => {
    m.nuovaComunicazione.reset();
    m.nuovaSegnalazione.reset();
    m.nuovaEvidenza.reset();
    setFatto(null);
    setModulo(quale);
  };
  const delPannello = (quale: Modulo) => ({
    m,
    onChiudi: () => {
      setModulo(null);
    },
    onFatto: () => {
      setModulo(null);
      setFatto(quale);
    },
  });
  if (pagina.error) return <AvvisoErrore errore={pagina.error} />;
  const dati = pagina.data;
  if (!dati) return <AttesaElenco />;
  return (
    <>
      {fatto ? <AvvisoOk>{t(`fatto.${fatto}`)}</AvvisoOk> : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Sezione
            titolo={t('comunicazioni')}
            azione={
              dati.gestione ? (
                <PulsanteNuovo testo={t('nuovaComunicazione')} onClick={apri('comunicazione')} />
              ) : null
            }
          >
            {dati.comunicazioni.length === 0 ? (
              <p className="text-neutro-600">{t('nessunaComunicazione')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-bordo">
                {dati.comunicazioni.map((c) => (
                  <VoceComunicazione
                    key={c.id}
                    tenantId={tenantId}
                    c={c}
                    gestione={dati.gestione}
                    m={m}
                  />
                ))}
              </ul>
            )}
            {m.presaVisione.error ? <AvvisoErrore errore={m.presaVisione.error} /> : null}
          </Sezione>
          <Segnalazioni tenantId={tenantId} dati={dati} m={m} onNuova={apri('segnalazione')} />
          <Evidenze tenantId={tenantId} dati={dati} m={m} onNuova={apri('evidenza')} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Riepilogo dati={dati} />
          <SezionePiano tenantId={tenantId} dati={dati} m={m} />
          <Verifiche tenantId={tenantId} gestione={dati.gestione} />
          {dati.gestione ? <Impostazioni dati={dati} m={m} /> : null}
        </div>
      </div>
      {modulo === 'comunicazione' ? (
        <NuovaComunicazione tenantId={tenantId} sedeId={sedeId} {...delPannello(modulo)} />
      ) : null}
      {modulo === 'segnalazione' ? <NuovaSegnalazione {...delPannello(modulo)} /> : null}
      {modulo === 'evidenza' ? (
        <NuovaEvidenza
          tenantId={tenantId}
          sedeId={sedeId}
          questionario={dati.impostazioni.questionarioAttivo}
          {...delPannello(modulo)}
        />
      ) : null}
    </>
  );
}

/**
 * F-233: cultura della sicurezza alimentare della sede corrente (cap. XI bis dell'all. II del
 * Reg. 852/2004). Nessun obbligo di compilazione: tutto facoltativo e senza frequenze. F-270: ciò
 * che si registra a sinistra e il riepilogo a destra; i tre moduli si aprono nel pannello.
 */
export function PaginaCultura() {
  const { t } = useTranslation('cultura');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      {/* L'avviso normativo resta in vista; le fonti sono dietro il suo «?». */}
      <Avviso tono="info">
        <div className="flex items-start gap-1">
          <p className="min-w-0 flex-1">{t('aiuto')}</p>
          <span className="-my-1.5 -mr-1.5 shrink-0">
            <Aiuto argomento={t('fonti')}>
              <a
                className="flex min-h-tocco items-center text-accento underline md:min-h-0"
                href={LINK_CULTURA.regolamento}
                target="_blank"
                rel="noreferrer"
              >
                {t('fonteRegolamento')}
              </a>
              <a
                className="flex min-h-tocco items-center text-accento underline md:min-h-0"
                href={LINK_CULTURA.comunicazione}
                target="_blank"
                rel="noreferrer"
              >
                {t('fonteComunicazione')}
              </a>
            </Aiuto>
          </span>
        </div>
      </Avviso>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {sede ? <Contenuto tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
