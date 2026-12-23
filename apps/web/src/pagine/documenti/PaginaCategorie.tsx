import type { CategoriaDocumento } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, useSalvaCategoria } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/categorie-documento');

function ModuloCategoria({
  tenantId,
  iniziale,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  iniziale?: CategoriaDocumento | undefined;
  onChiudi: () => void;
  onSalvata: (c: CategoriaDocumento) => void;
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
  const [tentato, setTentato] = useState(false);
  const numeri = useNumeri();
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const giorni = preavvisoLetto.valore;
  const preavvisoValido = !preavvisoLetto.errore;

  function invia() {
    setTentato(true);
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
      { onSuccess: onSalvata },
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
    <PannelloModulo
      titolo={iniziale ? t('modificaCategoria', { nome: iniziale.nome }) : t('nuovaCategoria')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaCategoria')}
      azioneInCorso={t('caricamento')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        etichetta={t('nomeCategoria')}
        value={nome}
        maxLength={80}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        aiuto={t('aiutoPreavviso')}
        inputMode="numeric"
        value={preavviso}
        maxLength={6}
        errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
        onChange={(e) => {
          setPreavviso(e.target.value);
        }}
      />
      {spunta(t('richiedeApprovazione'), approvazione, setApprovazione)}
      {spunta(t('visibileDipendenti'), dipendenti, setDipendenti)}
      {iniziale ? spunta(t('attiva'), attiva, setAttiva) : null}
    </PannelloModulo>
  );
}

/**
 * F-055: categorie dei documenti (preavviso e approvazione decisi dall'azienda). F-270: elenco
 * compatto, «Nuova categoria» e modifica nel pannello.
 */
export function PaginaCategorie() {
  const { t } = useTranslation('documenti');
  const { tenantId } = rotta.useParams();
  const categorie = useQuery(queryCategorie(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.documenti.livello === 'gestione';
  const [aperta, setAperta] = useState<CategoriaDocumento | 'nuova' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const voci = categorie.data?.categorie;
  const apri = (c: CategoriaDocumento | 'nuova') => {
    setEsito(null);
    setAperta(c);
  };
  const nomeDi = (c: CategoriaDocumento) => (c.attiva ? c.nome : `${c.nome} · ${t('disattivata')}`);
  const avviso = (c: CategoriaDocumento) =>
    c.preavvisoScadenzaGiorni
      ? t('conPreavviso', { giorni: c.preavvisoScadenzaGiorni })
      : t('senzaPreavviso');
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('titoloCategorie')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggioCategorie', { count: voci.length }) : null}
          </span>
        }
        azioni={
          gestione ? (
            <Pulsante
              onClick={() => {
                apri('nuova');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovaCategoria')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {categorie.error ? <AvvisoErrore errore={categorie.error} /> : null}
      {categorie.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaCategoria')} testo={t('vuotoCategorie')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titoloCategorie')}
          voci={voci}
          chiave={(c) => c.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonneCategorie.categoria'),
              cella: (c) => <CellaNome nome={nomeDi(c)} />,
            },
            {
              id: 'avviso',
              titolo: t('colonneCategorie.avviso'),
              className: 'w-56',
              cella: avviso,
            },
            {
              id: 'approvazione',
              titolo: t('colonneCategorie.approvazione'),
              className: 'w-44',
              cella: (c) => (c.richiedeApprovazione ? t('conApprovazione') : <CellaVuota />),
            },
            {
              id: 'visibilita',
              titolo: t('colonneCategorie.visibilita'),
              className: 'w-52',
              cella: (c) => (c.visibileDipendenti ? t('perDipendenti') : <CellaVuota />),
            },
          ]}
          riga={(c) => (
            <ContenutoRiga
              nome={nomeDi(c)}
              dati={[
                avviso(c),
                c.richiedeApprovazione && t('conApprovazione'),
                c.visibileDipendenti && t('perDipendenti'),
              ]}
            />
          )}
          apribile={() => gestione}
          apri={(c, proprieta) => (
            <button
              type="button"
              aria-label={t('modificaCategoria', { nome: c.nome })}
              onClick={() => {
                apri(c);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={
            gestione
              ? (c, forma) =>
                  forma === 'righe' ? null : (
                    <AzioniRiga
                      nome={c.nome}
                      principali={[
                        {
                          id: 'modifica',
                          Icona: Pencil,
                          etichetta: t('modificaBreveCategoria'),
                          nome: t('modificaCategoria', { nome: c.nome }),
                          onScegli: () => {
                            apri(c);
                          },
                        },
                      ]}
                    />
                  )
              : undefined
          }
        />
      ) : null}
      {aperta ? (
        <ModuloCategoria
          tenantId={tenantId}
          iniziale={aperta === 'nuova' ? undefined : aperta}
          onChiudi={() => {
            setAperta(null);
          }}
          onSalvata={(c) => {
            setAperta(null);
            setEsito(t('categoriaSalvata', { nome: c.nome }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
