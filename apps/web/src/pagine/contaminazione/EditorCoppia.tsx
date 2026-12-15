import {
  ALLERGENI_UE,
  CATEGORIE_PERICOLO,
  MISURE_CONTAMINAZIONE,
  pulizieRichieste,
  TIPI_CONTAMINAZIONE,
  type CodiceAllergene,
  type Contaminazione,
  type MisuraContaminazione,
  type TipoContaminazione,
} from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaContaminazione } from '../../api/contaminazione.js';
import { queryProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { queryPianoPulizie } from '../../api/pulizie.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** Caselle su due colonne con la loro legenda. */
function Caselle<V extends string>({
  voci,
  scelte,
  nome,
  onCambia,
}: {
  voci: readonly V[];
  scelte: readonly V[];
  nome: (v: V) => string;
  onCambia: (v: V) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-3">
      {voci.map((v) => (
        <label
          key={v}
          className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
        >
          <input
            type="checkbox"
            checked={scelte.includes(v)}
            onChange={() => {
              onCambia(v);
            }}
          />
          {nome(v)}
        </label>
      ))}
    </div>
  );
}

/** Etichetta accanto al menu, non intorno: avvolgendolo, il nome comprenderebbe tutte le voci. */
function Etichettata({
  etichetta,
  children,
}: {
  etichetta: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      {children(id)}
    </div>
  );
}

/** F-321/F-270: «Nuova coppia» e «Modifica» nel pannello laterale. */
export function EditorCoppia({
  tenantId,
  sedeId,
  iniziale,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  iniziale: Contaminazione | null;
  onChiudi: () => void;
  onSalvata: (coppia: string) => void;
}) {
  const { t } = useTranslation('contaminazione');
  const id = useId();
  const salva = useSalvaContaminazione(tenantId, sedeId);
  const pulizie = useQuery(queryPianoPulizie(tenantId, sedeId));
  const prodotti = useQuery(queryProdottiPulizia(tenantId));
  const [sorgente, setSorgente] = useState(iniziale?.sorgente ?? '');
  const [destinazione, setDestinazione] = useState(iniziale?.destinazione ?? '');
  const [tipo, setTipo] = useState<TipoContaminazione>(iniziale?.tipo ?? 'crudo_cotto');
  const [categoria, setCategoria] = useState<Contaminazione['categoriaPericolo']>(
    iniziale?.categoriaPericolo ?? 'biologico',
  );
  const [allergeni, setAllergeni] = useState<CodiceAllergene[]>(iniziale?.allergeni ?? []);
  const [misure, setMisure] = useState<MisuraContaminazione[]>(iniziale?.misure ?? []);
  const [descrizione, setDescrizione] = useState(iniziale?.descrizioneMisure ?? '');
  const [responsabile, setResponsabile] = useState(iniziale?.responsabile ?? '');
  const [voce, setVoce] = useState(iniziale?.vocePulizia?.id ?? '');
  const [prodotto, setProdotto] = useState(iniziale?.prodottoPulizia?.id ?? '');
  const [errori, setErrori] = useState<Record<string, string>>({});
  const servePulizia = pulizieRichieste(tipo, misure);
  const nomiAllergeni = new Map(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

  const alterna = <T extends string>(v: readonly T[], x: T) =>
    v.includes(x) ? v.filter((y) => y !== x) : [...v, x];

  function invia() {
    const nuovi: Record<string, string> = {};
    if (sorgente.trim() === '') nuovi['sorgente'] = t('obbligatorio');
    if (destinazione.trim() === '') nuovi['destinazione'] = t('obbligatorio');
    if (misure.length === 0) nuovi['misure'] = t('almenoUnaMisura');
    else if (servePulizia) nuovi['misure'] = t('servePulizia');
    setErrori(nuovi);
    if (Object.keys(nuovi).length > 0) return;
    salva.mutate(
      {
        id: iniziale?.id ?? null,
        sorgente: sorgente.trim(),
        destinazione: destinazione.trim(),
        tipo,
        categoriaPericolo: categoria,
        allergeni: tipo === 'allergene' ? allergeni : [],
        misure,
        descrizioneMisure: descrizione.trim() || null,
        responsabile: responsabile.trim() || null,
        vocePuliziaId: voce || null,
        prodottoPuliziaId: prodotto || null,
      },
      {
        onSuccess: () => {
          onSalvata(t('coppia', { sorgente: sorgente.trim(), destinazione: destinazione.trim() }));
        },
      },
    );
  }

  return (
    <PannelloModulo
      titolo={
        iniziale
          ? t('modificaDi', { sorgente: iniziale.sorgente, destinazione: iniziale.destinazione })
          : t('nuova')
      }
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <Campo
          data-autofocus=""
          etichetta={t('sorgente')}
          aiuto={t('aiutoSorgente')}
          value={sorgente}
          maxLength={200}
          errori={errori['sorgente'] ? [errori['sorgente']] : undefined}
          onChange={(e) => {
            setSorgente(e.target.value);
          }}
        />
        <Campo
          etichetta={t('destinazione')}
          aiuto={t('aiutoDestinazione')}
          value={destinazione}
          maxLength={200}
          errori={errori['destinazione'] ? [errori['destinazione']] : undefined}
          onChange={(e) => {
            setDestinazione(e.target.value);
          }}
        />
        <Etichettata etichetta={t('tipo')}>
          {(idCampo) => (
            <Selezione
              id={idCampo}
              value={tipo}
              onChange={(e) => {
                const v = e.target.value as TipoContaminazione;
                setTipo(v);
                if (v === 'allergene') setCategoria('allergene');
              }}
            >
              {TIPI_CONTAMINAZIONE.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </Selezione>
          )}
        </Etichettata>
        <Etichettata etichetta={t('pericolo')}>
          {(idCampo) => (
            <Selezione
              id={idCampo}
              value={categoria}
              onChange={(e) => {
                setCategoria(e.target.value as Contaminazione['categoriaPericolo']);
              }}
            >
              {CATEGORIE_PERICOLO.map((x) => (
                <option key={x} value={x}>
                  {t(`categorie.${x}`)}
                </option>
              ))}
            </Selezione>
          )}
        </Etichettata>
      </div>
      {tipo === 'allergene' ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-titolo-scheda">{t('allergeni')}</legend>
          <Caselle
            voci={ALLERGENI_UE.map((a) => a.codice)}
            scelte={allergeni}
            nome={(c) => nomiAllergeni.get(c) ?? c}
            onCambia={(c) => {
              setAllergeni((v) => alterna(v, c));
            }}
          />
        </fieldset>
      ) : null}
      <fieldset className="flex flex-col gap-1" aria-describedby={`${id}-misure`}>
        <legend className="mb-1 text-titolo-scheda">{t('misure')}</legend>
        <Caselle
          voci={MISURE_CONTAMINAZIONE}
          scelte={misure}
          nome={(m) => t(`misura.${m}`)}
          onCambia={(m) => {
            setMisure((v) => alterna(v, m));
          }}
        />
        {/* Obbligo di legge: resta in vista, non va nell'aiuto. */}
        {errori['misure'] ? (
          <p id={`${id}-misure`} className="text-sm font-medium text-tono-critico" role="alert">
            {errori['misure']}
          </p>
        ) : servePulizia ? (
          <p id={`${id}-misure`} className="text-sm text-neutro-700">
            {t('servePulizia')}
          </p>
        ) : null}
      </fieldset>
      <Campo
        etichetta={t('descrizioneMisure')}
        aiuto={t('aiutoDescrizione')}
        value={descrizione}
        maxLength={1000}
        onChange={(e) => {
          setDescrizione(e.target.value);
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
      <Etichettata etichetta={t('voceSelect')}>
        {(idCampo) => (
          <Selezione
            id={idCampo}
            value={voce}
            onChange={(e) => {
              setVoce(e.target.value);
            }}
          >
            <option value="">{t('nessunaVoce')}</option>
            {(pulizie.data?.voci ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.superficie}
              </option>
            ))}
          </Selezione>
        )}
      </Etichettata>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-prodotto`} className="font-medium md:text-sm">
          {t('prodottoSelect')}
        </label>
        <Selezione
          id={`${id}-prodotto`}
          value={prodotto}
          aria-describedby={`${id}-aiuto-prodotto`}
          onChange={(e) => {
            setProdotto(e.target.value);
          }}
        >
          <option value="">{t('nessunProdotto')}</option>
          {(prodotti.data?.prodotti ?? [])
            .filter((p) => p.attivo || p.id === iniziale?.prodottoPulizia?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
        </Selezione>
        <span id={`${id}-aiuto-prodotto`} className="text-sm text-neutro-600">
          {t('aiutoProdotto')}
        </span>
      </div>
    </PannelloModulo>
  );
}
