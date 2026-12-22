import { Avviso, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, useNuovoDocumento } from '../../api/documenti.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CampoFileDocumento, fileDocumentoValido } from './comune.js';

/**
 * F-055: nuovo documento (aziendale o della sede corrente) con il file della prima versione.
 * F-270: nel pannello laterale, sopra l'archivio o l'elenco di un tipo (`?nuovo=true`).
 */
export function NuovoDocumento({
  tenantId,
  categoriaIniziale,
  onChiudi,
}: {
  tenantId: string;
  /** Aprendo dall'elenco di un tipo, la categoria è già quella. */
  categoriaIniziale: string;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('documenti');
  const navigate = useNavigate();
  const { sede } = useSedeCorrente(tenantId);
  const categorie = useQuery(queryCategorie(tenantId));
  const salva = useNuovoDocumento(tenantId);
  const idCategoria = useId();
  const [titolo, setTitolo] = useState('');
  const [scelta, setScelta] = useState(categoriaIniziale);
  const [aziendale, setAziendale] = useState(true);
  const [scadenza, setScadenza] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [tentato, setTentato] = useState(false);
  // F-401: un solo invio per tocco ripetuto; stesso id nei nuovi tentativi (nessun doppione).
  const invio = useInvioUnico();
  const [id] = useState(() => crypto.randomUUID());
  const attive = categorie.data?.categorie.filter((c) => c.attiva) ?? [];
  // Una categoria non più attiva non si può scegliere, anche se l'elenco aperto è il suo.
  const categoriaId = attive.some((c) => c.id === scelta) ? scelta : '';
  const mancaCategoria = tentato && !categoriaId;

  function invia() {
    setTentato(true);
    if (!titolo.trim() || !categoriaId || !fileDocumentoValido(file)) return;
    void invio(async () => {
      const d = await salva.mutateAsync({
        id,
        titolo: titolo.trim(),
        categoriaId,
        sedeId: aziendale ? null : (sede?.id ?? null),
        scadenza: scadenza || null,
        note: note.trim() || null,
        file,
      });
      void navigate({
        to: '/t/$tenantId/documenti/$documentoId',
        params: { tenantId, documentoId: d.id },
      });
    });
  }

  return (
    <PannelloModulo
      titolo={t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('caricamento')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      {attive.length === 0 && categorie.isSuccess ? (
        <Avviso tono="attenzione">
          <p>{t('primaCategoria')}</p>
        </Avviso>
      ) : null}
      <Campo
        etichetta={t('campoTitolo')}
        value={titolo}
        maxLength={200}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idCategoria} className="font-medium md:text-sm">
          {t('categoria')}
        </label>
        <Selezione
          id={idCategoria}
          value={categoriaId}
          aria-invalid={mancaCategoria || undefined}
          aria-describedby={mancaCategoria ? `${idCategoria}-errore` : undefined}
          onChange={(e) => {
            setScelta(e.target.value);
          }}
        >
          <option value="">{t('scegli')}</option>
          {attive.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Selezione>
        {mancaCategoria ? (
          <p id={`${idCategoria}-errore`} className="text-sm font-medium text-tono-critico">
            {t('obbligatorio')}
          </p>
        ) : null}
      </div>
      <CampoFileDocumento file={file} tentato={tentato} onFile={setFile} />
      <fieldset className="flex flex-col">
        <legend className="font-medium md:text-sm">{t('ambito')}</legend>
        <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
          <input
            type="radio"
            name="ambito"
            className="size-5"
            checked={aziendale}
            onChange={() => {
              setAziendale(true);
            }}
          />
          <span>{t('tuttaAzienda')}</span>
        </label>
        {sede ? (
          <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
            <input
              type="radio"
              name="ambito"
              className="size-5"
              checked={!aziendale}
              onChange={() => {
                setAziendale(false);
              }}
            />
            <span>{t('soloSede', { nome: sede.nome })}</span>
          </label>
        ) : null}
      </fieldset>
      <Campo
        etichetta={t('campoScadenza')}
        type="date"
        value={scadenza}
        onChange={(e) => {
          setScadenza(e.target.value);
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
