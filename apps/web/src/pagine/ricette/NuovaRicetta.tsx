import { TIPI_RICETTA, type Ricetta, type TipoRicetta } from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useRicette } from '../../api/ricette.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { ErroreRicetta } from './ErroreRicetta.js';

/** F-142/F-270: nome e tipo; poi si apre la ricetta per gli ingredienti. */
export function NuovaRicetta({
  tenantId,
  nomi,
  onChiudi,
  onCreata,
}: {
  tenantId: string;
  nomi: Map<string, string>;
  onChiudi: () => void;
  onCreata: (r: Ricetta) => void;
}) {
  const { t } = useTranslation('ricette');
  const { crea } = useRicette(tenantId);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoRicetta>('prodotto');
  const [tentato, setTentato] = useState(false);
  // F-412 (collaudo B-34): un solo invio per tocchi ripetuti e stesso id nei nuovi tentativi, così
  // la ricetta creata si apre invece di «Esiste già una ricetta con questo nome».
  const invio = useInvioUnico();
  const [id] = useState(() => crypto.randomUUID());
  // F-411: il nome già usato si segnala accanto al campo, non in fondo al modulo.
  const doppio = crea.error instanceof ErroreApi && crea.error.codice === 'NOME_DUPLICATO';
  return (
    <PannelloModulo
      titolo={t('nuova')}
      descrizione={t('nuovaDescrizione')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (!nome.trim()) return;
        void invio(async () => {
          onCreata(await crea.mutateAsync({ id, nome: nome.trim(), tipo }));
        });
      }}
      azione={t('crea')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error && !doppio ? <ErroreRicetta errore={crea.error} nomi={nomi} /> : null}
    >
      <Campo
        data-autofocus=""
        etichetta={t('nome')}
        value={nome}
        errori={
          tentato && !nome.trim()
            ? [t('erroreNome')]
            : doppio
              ? [t('errori.nomeDuplicato')]
              : undefined
        }
        onChange={(e) => {
          setNome(e.target.value);
          if (doppio) crea.reset();
        }}
      />
      <label className="flex flex-col gap-1">
        <span className="font-medium md:text-sm">{t('tipo')}</span>
        <Selezione
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoRicetta);
          }}
        >
          {TIPI_RICETTA.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </Selezione>
      </label>
      <p className="text-sm text-neutro-600">{t('aiutoTipo')}</p>
    </PannelloModulo>
  );
}
