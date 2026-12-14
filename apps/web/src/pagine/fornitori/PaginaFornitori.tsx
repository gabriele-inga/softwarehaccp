import { normalizzaPartitaIva, type Fornitore } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryFornitori, useSalvaFornitore } from '../../api/fornitori.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { BadgeStatoQualifica } from '../qualifica-fornitori/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/fornitori');

function Modulo({
  tenantId,
  iniziale,
  onFatto,
}: {
  tenantId: string;
  iniziale?: Fornitore;
  onFatto: () => void;
}) {
  const { t } = useTranslation('fornitori');
  const salva = useSalvaFornitore(tenantId);
  const [ragione, setRagione] = useState(iniziale?.ragioneSociale ?? '');
  const [piva, setPiva] = useState(iniziale?.partitaIva ?? '');
  const [categorie, setCategorie] = useState(iniziale?.categorie.join(', ') ?? '');
  const [referente, setReferente] = useState(iniziale?.contatti.referente ?? '');
  const [telefono, setTelefono] = useState(iniziale?.contatti.telefono ?? '');
  const [email, setEmail] = useState(iniziale?.contatti.email ?? '');
  const [note, setNote] = useState(iniziale?.note ?? '');
  const [attivo, setAttivo] = useState(iniziale?.attivo ?? true);
  const [tentato, setTentato] = useState(false);
  const pivaValida = piva.trim() === '' || normalizzaPartitaIva(piva) !== null;

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!ragione.trim() || !pivaValida) return;
    salva.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        ragioneSociale: ragione.trim(),
        partitaIva: piva.trim() || null,
        categorie: categorie
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        contatti: { referente, telefono, email },
        note,
        attivo,
      },
      { onSuccess: onFatto },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg border border-bordo bg-superficie p-4"
    >
      <Campo
        etichetta={t('ragioneSociale')}
        value={ragione}
        maxLength={200}
        errori={tentato && !ragione.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setRagione(e.target.value);
        }}
      />
      <Campo
        etichetta={t('partitaIva')}
        aiuto={t('aiutoPartitaIva')}
        inputMode="numeric"
        value={piva}
        maxLength={20}
        errori={tentato && !pivaValida ? [t('partitaIvaNonValida')] : undefined}
        onChange={(e) => {
          setPiva(e.target.value);
        }}
      />
      <Campo
        etichetta={t('categorie')}
        aiuto={t('aiutoCategorie')}
        value={categorie}
        onChange={(e) => {
          setCategorie(e.target.value);
        }}
      />
      <Campo
        etichetta={t('referente')}
        value={referente}
        maxLength={120}
        onChange={(e) => {
          setReferente(e.target.value);
        }}
      />
      <Campo
        etichetta={t('telefono')}
        type="tel"
        value={telefono}
        maxLength={40}
        onChange={(e) => {
          setTelefono(e.target.value);
        }}
      />
      <Campo
        etichetta={t('email')}
        type="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={2000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {iniziale ? (
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={attivo}
            onChange={(e) => {
              setAttivo(e.target.checked);
            }}
          />
          <span>{t('attivo')}</span>
        </label>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-038: anagrafica semplice dei fornitori con ricerca per nome. */
export function PaginaFornitori() {
  const { t } = useTranslation('fornitori');
  const { t: tq } = useTranslation('qualificaFornitori');
  const { tenantId } = rotta.useParams();
  const [q, setQ] = useState('');
  const [tutti, setTutti] = useState(false);
  const fornitori = useQuery({
    ...queryFornitori(tenantId, { q: q.trim(), tutti }),
    placeholderData: keepPreviousData,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const [aperto, setAperto] = useState<string | null>(null);
  const [nuovo, setNuovo] = useState(false);

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      {/* F-232: impostazioni della qualifica (facoltativa). */}
      <Link
        to="/t/$tenantId/impostazioni/qualifica-fornitori"
        params={{ tenantId }}
        className="self-start font-medium text-accento hover:underline"
      >
        {tq('vediImpostazioni')}
      </Link>
      <Campo
        etichetta={t('cerca')}
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
        }}
      />
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={tutti}
          onChange={(e) => {
            setTutti(e.target.checked);
          }}
        />
        <span>{t('ancheDisattivati')}</span>
      </label>
      {scrive ? (
        nuovo ? (
          <section
            className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
            aria-label={t('nuovo')}
          >
            <h2 className="text-titolo-sezione">{t('nuovo')}</h2>
            <Modulo
              tenantId={tenantId}
              onFatto={() => {
                setNuovo(false);
              }}
            />
            <Pulsante
              variante="fantasma"
              className="self-start"
              onClick={() => {
                setNuovo(false);
              }}
            >
              {t('annulla')}
            </Pulsante>
          </section>
        ) : (
          <Pulsante
            className="self-start"
            onClick={() => {
              setNuovo(true);
            }}
          >
            {t('nuovo')}
          </Pulsante>
        )
      ) : null}
      {fornitori.error ? <AvvisoErrore errore={fornitori.error} /> : null}
      {fornitori.isSuccess && fornitori.data.fornitori.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {fornitori.data?.fornitori.map((f) => (
          <li key={f.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/t/$tenantId/fornitori/$fornitoreId"
                params={{ tenantId, fornitoreId: f.id }}
                aria-label={tq('apriScheda', { nome: f.ragioneSociale })}
                className="font-medium text-accento hover:underline"
              >
                {f.ragioneSociale}
                {f.attivo ? '' : ` · ${t('disattivato')}`}
              </Link>
              {f.statoQualifica ? <BadgeStatoQualifica stato={f.statoQualifica} /> : null}
            </div>
            {f.partitaIva ? (
              <span className="text-sm text-neutro-600">
                {t('pivaBreve', { piva: f.partitaIva })}
              </span>
            ) : null}
            {f.categorie.length > 0 ? (
              <span className="text-sm text-neutro-600">{f.categorie.join(' · ')}</span>
            ) : null}
            {[f.contatti.referente, f.contatti.telefono, f.contatti.email].some(Boolean) ? (
              <span className="text-sm">
                {[f.contatti.referente, f.contatti.telefono, f.contatti.email]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : null}
            {f.note ? <span className="text-sm whitespace-pre-line">{f.note}</span> : null}
            {scrive ? (
              aperto === f.id ? (
                <Modulo
                  tenantId={tenantId}
                  iniziale={f}
                  onFatto={() => {
                    setAperto(null);
                  }}
                />
              ) : (
                <Pulsante
                  variante="secondario"
                  className="self-start"
                  onClick={() => {
                    setAperto(f.id);
                  }}
                >
                  {t('modifica', { nome: f.ragioneSociale })}
                </Pulsante>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
