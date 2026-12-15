import {
  TIPI_CAMPO,
  TIPI_MODELLO,
  type Compilazione,
  type ModelloRegistro,
  type TipoCampo,
  type TipoModello,
} from '@haccp/shared';
import { AreaTesto, Avviso, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaModello } from '../../api/modelli.js';
import {
  queryCollegamenti,
  queryRiferimenti,
  useCollegaRiferimenti,
} from '../../api/riferimenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { ModuloCompilazione } from '../compila/ModuloCompilazione.js';
import { bozzaDaCampo, bozzaVuota, campiDaBozza, type BozzaCampo } from './modulo-modello.js';

/**
 * Tipi che l'editor propone: la firma ha il suo flusso (F-035); la durata calcolata arriva dai
 * template (F-045) e si conserva, ma non si crea da qui.
 */
const TIPI_EDITOR = TIPI_CAMPO.filter((t) => t !== 'firma' && t !== 'durata');
const ID_ANTEPRIMA = '00000000-0000-4000-8000-000000000000';

function EditorCampo({
  bozza,
  indice,
  totale,
  onCambia,
  onSposta,
  onTogli,
}: {
  bozza: BozzaCampo;
  indice: number;
  totale: number;
  onCambia: (b: BozzaCampo) => void;
  onSposta: (verso: -1 | 1) => void;
  onTogli: () => void;
}) {
  const { t } = useTranslation('modelli');
  const idTipo = useId();
  const idOpzioni = useId();
  const n = indice + 1;
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-bordo p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{t('campoN', { n })}</span>
        <span className="flex">
          <PulsanteAzione
            azione={{
              id: 'su',
              Icona: ArrowUp,
              etichetta: t('su', { n }),
              disattivata: indice === 0,
              onScegli: () => {
                onSposta(-1);
              },
            }}
          />
          <PulsanteAzione
            azione={{
              id: 'giu',
              Icona: ArrowDown,
              etichetta: t('giu', { n }),
              disattivata: indice === totale - 1,
              onScegli: () => {
                onSposta(1);
              },
            }}
          />
          <PulsanteAzione
            azione={{ id: 'togli', Icona: Trash2, etichetta: t('togli', { n }), onScegli: onTogli }}
          />
        </span>
      </div>
      <Campo
        etichetta={t('etichettaN', { n })}
        value={bozza.etichetta}
        maxLength={80}
        onChange={(e) => {
          onCambia({ ...bozza, etichetta: e.target.value });
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idTipo} className="font-medium md:text-sm">
          {t('tipoN', { n })}
        </label>
        <Selezione
          id={idTipo}
          value={bozza.tipo}
          onChange={(e) => {
            onCambia({ ...bozza, tipo: e.target.value as TipoCampo });
          }}
        >
          {(bozza.tipo === 'durata' ? [...TIPI_EDITOR, 'durata' as const] : TIPI_EDITOR).map(
            (tipo) => (
              <option key={tipo} value={tipo}>
                {t(`tipiCampo.${tipo}`)}
              </option>
            ),
          )}
        </Selezione>
      </div>
      {bozza.tipo === 'numero' ? (
        <div className="grid grid-cols-2 gap-2">
          <Campo
            etichetta={t('unita')}
            value={bozza.unita}
            maxLength={20}
            onChange={(e) => {
              onCambia({ ...bozza, unita: e.target.value });
            }}
          />
          <Campo
            etichetta={t('decimali')}
            inputMode="numeric"
            value={bozza.decimali}
            maxLength={1}
            onChange={(e) => {
              onCambia({ ...bozza, decimali: e.target.value.replace(/[^0-3]/g, '') });
            }}
          />
        </div>
      ) : null}
      {bozza.tipo === 'scelta_singola' || bozza.tipo === 'scelta_multipla' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idOpzioni} className="font-medium md:text-sm">
            {t('opzioni')}
          </label>
          <AreaTesto
            id={idOpzioni}
            rows={3}
            value={bozza.opzioni}
            onChange={(e) => {
              onCambia({ ...bozza, opzioni: e.target.value });
            }}
          />
          <p className="text-sm text-neutro-600">{t('aiutoOpzioni')}</p>
        </div>
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={bozza.obbligatorio}
          onChange={(e) => {
            onCambia({ ...bozza, obbligatorio: e.target.checked });
          }}
        />
        <span>{t('obbligatorio')}</span>
      </label>
    </li>
  );
}

/**
 * F-027: editor di un modello; F-270: nel pannello largo, campi a sinistra e anteprima con i
 * riferimenti a destra.
 */
export function EditorModello({
  tenantId,
  iniziale,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale?: ModelloRegistro | undefined;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('modelli');
  const salva = useSalvaModello(tenantId);
  const idTipoModello = useId();
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [tipo, setTipo] = useState<TipoModello>(iniziale?.tipo ?? 'personalizzato');
  const [bozze, setBozze] = useState<BozzaCampo[]>(
    iniziale ? iniziale.campi.map(bozzaDaCampo) : [{ ...bozzaVuota() }],
  );
  const [anteprima, setAnteprima] = useState(false);
  const [tentato, setTentato] = useState(false);
  const esito = campiDaBozza(bozze);
  // F-159: riferimenti normativi del catalogo collegati al modello.
  const catalogo = useQuery(queryRiferimenti(tenantId));
  const collegati = useQuery({
    ...queryCollegamenti(tenantId, 'modello_registro', iniziale?.id ?? ''),
    enabled: iniziale !== undefined,
  });
  const collega = useCollegaRiferimenti(tenantId);
  const caricati = (collegati.data?.riferimenti ?? []).map((r) => r.id);
  const [scelti, setScelti] = useState<string[] | null>(null);
  const riferimenti = scelti ?? caricati;

  function invia() {
    setTentato(true);
    if (!nome.trim() || !esito.ok) return;
    salva.mutate(
      { ...(iniziale ? { id: iniziale.id } : {}), nome: nome.trim(), tipo, campi: esito.campi },
      {
        onSuccess: (modello) => {
          if (scelti === null) {
            onSalvato();
            return;
          }
          collega.mutate(
            { entitaTipo: 'modello_registro', entitaId: modello.id, riferimenti: scelti },
            { onSuccess: onSalvato },
          );
        },
      },
    );
  }
  const datiAnteprima: Compilazione | null = esito.ok
    ? {
        puntoId: ID_ANTEPRIMA,
        sedeId: ID_ANTEPRIMA,
        nome: nome || t('anteprima'),
        locale: null,
        attivo: true,
        configurato: true,
        valoriEsempio: false,
        apreNcAuto: false,
        // In anteprima niente foto (si caricherebbero davvero).
        campi: esito.campi.filter((c) => c.tipo !== 'foto' && c.tipo !== 'allegato'),
        limiti: {},
        azioniCorrettive: [],
        fornitori: [{ id: ID_ANTEPRIMA, nome: t('fornitoreEsempio') }],
        lotti: [{ id: ID_ANTEPRIMA, origine: 'lotto', codice: 'L1', nome: t('lottoEsempio') }],
      }
    : null;

  return (
    <PannelloModulo
      larghezza="larga"
      titolo={iniziale ? t('modifica', { nome: iniziale.nome }) : t('nuovo')}
      descrizione={iniziale ? t('nuovaVersione') : undefined}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending || collega.isPending}
      avviso={
        <>
          {tentato && !esito.ok ? (
            <Avviso tono="critico" role="alert">
              <ul>
                {esito.errori.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Avviso>
          ) : null}
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          {collega.error ? <AvvisoErrore errore={collega.error} /> : null}
        </>
      }
    >
      <Avviso tono="attenzione">{t('avviso')}</Avviso>
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('nome')}
            value={nome}
            maxLength={120}
            errori={tentato && !nome.trim() ? [t('obbligatorioCampo')] : undefined}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
          {iniziale ? null : (
            <div className="flex flex-col gap-1">
              <label htmlFor={idTipoModello} className="font-medium md:text-sm">
                {t('tipoModello')}
              </label>
              <Selezione
                id={idTipoModello}
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value as TipoModello);
                }}
              >
                {TIPI_MODELLO.map((x) => (
                  <option key={x} value={x}>
                    {t(`tipiModello.${x}`)}
                  </option>
                ))}
              </Selezione>
            </div>
          )}
          <ol className="flex flex-col gap-2" aria-label={t('campi')}>
            {bozze.map((b, i) => (
              <EditorCampo
                key={i}
                bozza={b}
                indice={i}
                totale={bozze.length}
                onCambia={(nuova) => {
                  setBozze((v) => v.map((x, j) => (j === i ? nuova : x)));
                }}
                onSposta={(verso) => {
                  setBozze((v) => {
                    const c = [...v];
                    const [x] = c.splice(i, 1);
                    if (x) c.splice(i + verso, 0, x);
                    return c;
                  });
                }}
                onTogli={() => {
                  setBozze((v) => v.filter((_, j) => j !== i));
                }}
              />
            ))}
          </ol>
          <Pulsante
            variante="secondario"
            className="self-start"
            onClick={() => {
              setBozze((v) => [...v, bozzaVuota()]);
            }}
          >
            {t('aggiungiCampo')}
          </Pulsante>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <label className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={anteprima}
              onChange={(e) => {
                setAnteprima(e.target.checked);
              }}
            />
            <span>{t('mostraAnteprima')}</span>
          </label>
          {anteprima ? (
            <section
              aria-label={t('anteprima')}
              className="flex flex-col gap-2 rounded-lg border-2 border-dashed border-bordo-controllo p-3"
              // L'anteprima ha un suo modulo: scriverci o inviarlo non tocca il modello.
              onChange={(e) => {
                e.stopPropagation();
              }}
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <h3 className="font-semibold">
                {t('anteprimaDi', { nome: nome || t('anteprima') })}
              </h3>
              {datiAnteprima ? (
                <ModuloCompilazione
                  tenantId={tenantId}
                  dati={datiAnteprima}
                  inCorso={false}
                  errore={null}
                  onConferma={() => undefined}
                />
              ) : (
                <p>{t('anteprimaNonPronta')}</p>
              )}
            </section>
          ) : null}
          {catalogo.data && catalogo.data.riferimenti.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-medium md:text-sm">{t('riferimenti')}</legend>
              {catalogo.data.riferimenti.map((r) => (
                <label key={r.id} className="flex min-h-tocco items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={riferimenti.includes(r.id)}
                    onChange={(e) => {
                      setScelti(
                        e.target.checked
                          ? [...riferimenti, r.id]
                          : riferimenti.filter((x) => x !== r.id),
                      );
                    }}
                  />
                  <span>{r.titolo}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
        </div>
      </div>
    </PannelloModulo>
  );
}
