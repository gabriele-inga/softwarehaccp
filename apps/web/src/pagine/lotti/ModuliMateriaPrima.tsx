import { MAX_DURATA_GIORNI, type Fornitore, type MateriaPrima } from '@haccp/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMateriePrime } from '../../api/lotti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** F-241: durata dal campo di testo; vuoto = nessuna, `undefined` = non valida. */
function leggiDurata(testo: string): number | null | undefined {
  if (testo.trim() === '') return null;
  const n = Number(testo);
  return Number.isInteger(n) && n > 0 && n <= MAX_DURATA_GIORNI ? n : undefined;
}

/** F-139: nuova materia prima; F-270: nel pannello laterale. */
export function NuovaMateriaPrima({
  tenantId,
  fornitori,
  onChiudi,
  onCreata,
}: {
  tenantId: string;
  fornitori: readonly Fornitore[];
  onChiudi: () => void;
  onCreata: (nome: string) => void;
}) {
  const { t } = useTranslation('lotti');
  const { crea } = useMateriePrime(tenantId);
  const [nuova, setNuova] = useState({
    nome: '',
    categoria: '',
    unita: '',
    fornitori: [] as string[],
    durata: '',
  });
  const [tentato, setTentato] = useState(false);
  const nome = nuova.nome.trim();
  const durataGiorni = leggiDurata(nuova.durata);
  function invia() {
    setTentato(true);
    if (!nome || durataGiorni === undefined) return;
    crea.mutate(
      {
        nome,
        categoria: nuova.categoria.trim() || null,
        unita: nuova.unita.trim() || null,
        fornitori: nuova.fornitori,
        durataGiorni,
      },
      {
        onSuccess: () => {
          onCreata(nome);
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('materie.nuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('materie.crea')}
      azioneInCorso={t('materie.creazione')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <Campo
        data-autofocus=""
        etichetta={t('materie.nome')}
        value={nuova.nome}
        errori={tentato && !nome ? [t('materie.erroreNome')] : undefined}
        onChange={(e) => {
          setNuova((n) => ({ ...n, nome: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.categoria')}
        value={nuova.categoria}
        onChange={(e) => {
          setNuova((n) => ({ ...n, categoria: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.unita')}
        value={nuova.unita}
        onChange={(e) => {
          setNuova((n) => ({ ...n, unita: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.durata')}
        aiuto={t('materie.durataAiuto')}
        inputMode="numeric"
        value={nuova.durata}
        errori={tentato && durataGiorni === undefined ? [t('materie.durataNonValida')] : undefined}
        onChange={(e) => {
          setNuova((n) => ({ ...n, durata: e.target.value.replace(/\D/g, '') }));
        }}
      />
      {fornitori.length > 0 ? (
        <fieldset className="flex flex-col">
          <legend className="mb-1 font-medium md:text-sm">{t('materie.fornitori')}</legend>
          {fornitori.map((f) => (
            <label
              key={f.id}
              className="flex min-h-tocco items-center gap-3 md:min-h-controllo md:text-sm"
            >
              <input
                type="checkbox"
                checked={nuova.fornitori.includes(f.id)}
                onChange={(e) => {
                  setNuova((n) => ({
                    ...n,
                    fornitori: e.target.checked
                      ? [...n.fornitori, f.id]
                      : n.fornitori.filter((x) => x !== f.id),
                  }));
                }}
              />
              <span>{f.ragioneSociale}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </PannelloModulo>
  );
}

/** F-241: modifica della durata di una materia prima (vuoto = nessuna durata). */
export function ModificaDurata({
  tenantId,
  materia,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  materia: MateriaPrima;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('lotti');
  const { modifica } = useMateriePrime(tenantId);
  const [valore, setValore] = useState(
    materia.durataGiorni === null ? '' : String(materia.durataGiorni),
  );
  const [tentato, setTentato] = useState(false);
  const durataGiorni = leggiDurata(valore);
  return (
    <PannelloModulo
      titolo={t('materie.modificaDurataDi', { nome: materia.nome })}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (durataGiorni === undefined) return;
        modifica.mutate({ id: materia.id, durataGiorni }, { onSuccess: onSalvata });
      }}
      azione={t('materie.salvaDurata')}
      azioneInCorso={t('materie.creazione')}
      inCorso={modifica.isPending}
      avviso={modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
    >
      <Campo
        data-autofocus=""
        etichetta={t('materie.durataDi', { nome: materia.nome })}
        aiuto={t('materie.durataAiuto')}
        inputMode="numeric"
        value={valore}
        errori={tentato && durataGiorni === undefined ? [t('materie.durataNonValida')] : undefined}
        onChange={(e) => {
          setValore(e.target.value.replace(/\D/g, ''));
        }}
      />
    </PannelloModulo>
  );
}
