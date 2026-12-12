import type { CategoriaDocumento } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, useSalvaCategoria } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/categorie-documento');

function Modulo({
  tenantId,
  iniziale,
  onFatto,
}: {
  tenantId: string;
  iniziale?: CategoriaDocumento;
  onFatto: () => void;
}) {
  const { t } = useTranslation('documenti');
  const salva = useSalvaCategoria(tenantId);
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [preavviso, setPreavviso] = useState(
    iniziale?.preavvisoScadenzaGiorni ? String(iniziale.preavvisoScadenzaGiorni) : '',
  );
  const [approvazione, setApprovazione] = useState(iniziale?.richiedeApprovazione ?? false);
  const [dipendenti, setDipendenti] = useState(iniziale?.visibileDipendenti ?? false);
  const [attiva, setAttiva] = useState(iniziale?.attiva ?? true);
  const giorni = preavviso ? Number(preavviso) : null;
  const preavvisoValido =
    giorni === null || (Number.isInteger(giorni) && giorni >= 1 && giorni <= 365);

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim() || !preavvisoValido) return;
    salva.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        nome: nome.trim(),
        preavvisoScadenzaGiorni: giorni,
        richiedeApprovazione: approvazione,
        visibileDipendenti: dipendenti,
        attiva,
      },
      { onSuccess: onFatto },
    );
  }
  const spunta = (etichetta: string, valore: boolean, cambia: (v: boolean) => void) => (
    <label className="flex min-h-tocco items-center gap-3">
      <input
        type="checkbox"
        className="size-5"
        checked={valore}
        onChange={(e) => {
          cambia(e.target.checked);
        }}
      />
      <span>{etichetta}</span>
    </label>
  );
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <Campo
        etichetta={t('nomeCategoria')}
        value={nome}
        maxLength={80}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        aiuto={t('aiutoPreavviso')}
        inputMode="numeric"
        value={preavviso}
        errori={preavvisoValido ? undefined : [t('preavvisoNonValido')]}
        onChange={(e) => {
          setPreavviso(e.target.value.replace(/\D/g, ''));
        }}
      />
      {spunta(t('richiedeApprovazione'), approvazione, setApprovazione)}
      {spunta(t('visibileDipendenti'), dipendenti, setDipendenti)}
      {iniziale ? spunta(t('attiva'), attiva, setAttiva) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('salvaCategoria')}
        testoInCorso={t('caricamento')}
      />
    </form>
  );
}

/** F-055: categorie dei documenti (preavviso e approvazione decisi dall'azienda). */
export function PaginaCategorie() {
  const { t } = useTranslation('documenti');
  const { tenantId } = rotta.useParams();
  const categorie = useQuery(queryCategorie(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.documenti.livello === 'gestione';
  const [aperta, setAperta] = useState<string | null>(null);
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titoloCategorie')} />
      {categorie.error ? <AvvisoErrore errore={categorie.error} /> : null}
      <ul className="flex flex-col gap-2">
        {categorie.data?.categorie.map((c) => (
          <li key={c.id} className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
            <span className="font-medium">
              {c.nome}
              {c.attiva ? '' : ` · ${t('disattivata')}`}
            </span>
            <span className="text-sm text-neutro-600">
              {c.preavvisoScadenzaGiorni
                ? t('conPreavviso', { giorni: c.preavvisoScadenzaGiorni })
                : t('senzaPreavviso')}
              {c.richiedeApprovazione ? ` · ${t('conApprovazione')}` : ''}
              {c.visibileDipendenti ? ` · ${t('perDipendenti')}` : ''}
            </span>
            {gestione ? (
              aperta === c.id ? (
                <Modulo
                  tenantId={tenantId}
                  iniziale={c}
                  onFatto={() => {
                    setAperta(null);
                  }}
                />
              ) : (
                <Pulsante
                  variante="secondario"
                  className="self-start"
                  onClick={() => {
                    setAperta(c.id);
                  }}
                >
                  {t('modificaCategoria', { nome: c.nome })}
                </Pulsante>
              )
            ) : null}
          </li>
        ))}
      </ul>
      {gestione ? (
        <section className="flex flex-col gap-2" aria-label={t('nuovaCategoria')}>
          <h2 className="text-titolo-sezione">{t('nuovaCategoria')}</h2>
          <Modulo key={categorie.dataUpdatedAt} tenantId={tenantId} onFatto={() => undefined} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
