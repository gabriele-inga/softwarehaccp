import type { MenuAllergeni as Menu } from '@haccp/shared';
import { CampoTesto, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaMenuAllergeni } from '../../api/allergeni.js';
import { queryRicette } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { classePulsanteIcona } from '../../componenti/elenco/azioni.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

interface Voce {
  ricettaId: string;
  sostituzioni: string;
}

/** F-320/F-270: nome, nota e piatti del menu nel pannello largo, ogni piatto su una riga. */
export function EditorMenu({
  tenantId,
  iniziale,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale: Menu | null;
  onChiudi: () => void;
  onSalvato: (nome: string) => void;
}) {
  const { t } = useTranslation('allergeni');
  const ricette = useQuery(queryRicette(tenantId));
  const salva = useSalvaMenuAllergeni(tenantId);
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [note, setNote] = useState(iniziale?.note ?? '');
  const [voci, setVoci] = useState<Voce[]>(
    iniziale?.piatti.map((p) => ({ ricettaId: p.ricettaId, sostituzioni: p.sostituzioni ?? '' })) ??
      [],
  );
  const [errore, setErrore] = useState<'nomeObbligatorio' | 'doppio' | null>(null);
  const disponibili = ricette.data?.ricette ?? [];
  const cambia = (i: number, v: Partial<Voce>) => {
    setVoci((x) => x.map((y, j) => (j === i ? { ...y, ...v } : y)));
  };

  function invia() {
    const scelte = voci.filter((v) => v.ricettaId !== '');
    if (nome.trim() === '') {
      setErrore('nomeObbligatorio');
      return;
    }
    if (new Set(scelte.map((v) => v.ricettaId)).size !== scelte.length) {
      setErrore('doppio');
      return;
    }
    setErrore(null);
    salva.mutate(
      {
        id: iniziale?.id ?? null,
        nome: nome.trim(),
        note: note.trim() || null,
        voci: scelte.map((v) => ({
          ricettaId: v.ricettaId,
          sostituzioni: v.sostituzioni.trim() || null,
        })),
      },
      {
        onSuccess: () => {
          onSalvato(nome.trim());
        },
      },
    );
  }

  return (
    <PannelloModulo
      titolo={iniziale ? t('menu.modificaDi', { nome: iniziale.nome }) : t('menu.nuovo')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('menu.salva')}
      azioneInCorso={t('menu.salvataggio')}
      inCorso={salva.isPending}
      avviso={
        errore === 'doppio' ? (
          <p className="text-sm font-medium text-tono-critico" role="alert">
            {t('menu.doppio')}
          </p>
        ) : salva.error ? (
          <AvvisoErrore errore={salva.error} />
        ) : null
      }
    >
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
        <Campo
          data-autofocus=""
          etichetta={t('menu.nome')}
          value={nome}
          maxLength={120}
          errori={errore === 'nomeObbligatorio' ? [t('menu.nomeObbligatorio')] : undefined}
          onChange={(e) => {
            setNome(e.target.value);
          }}
        />
        <Campo
          etichetta={t('menu.note')}
          aiuto={t('menu.aiutoNote')}
          value={note}
          maxLength={1000}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-titolo-scheda">{t('menu.piatti')}</legend>
        <p className="text-sm text-neutro-600">{t('menu.aiutoSostituzioni')}</p>
        {voci.map((v, i) => {
          const n = i + 1;
          return (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_3rem] gap-2 rounded-md bg-primario/5 p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] md:rounded-none md:bg-transparent md:p-0"
            >
              <Selezione
                className="col-span-2 md:col-span-1"
                aria-label={t('menu.piatto', { n })}
                value={v.ricettaId}
                onChange={(e) => {
                  cambia(i, { ricettaId: e.target.value });
                }}
              >
                <option value="">{t('menu.scegli')}</option>
                {disponibili.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
              </Selezione>
              <CampoTesto
                aria-label={t('menu.sostituzioniDi', { n })}
                placeholder={t('menu.sostituzioniSegnaposto')}
                value={v.sostituzioni}
                maxLength={300}
                onChange={(e) => {
                  cambia(i, { sostituzioni: e.target.value });
                }}
              />
              <button
                type="button"
                className={classePulsanteIcona}
                onClick={() => {
                  setVoci((x) => x.filter((_, j) => j !== i));
                }}
              >
                <Trash2 aria-hidden="true" className="size-5 md:size-4.5" />
                <span className="sr-only">{t('menu.togli', { n })}</span>
              </button>
            </div>
          );
        })}
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            setVoci((x) => [...x, { ricettaId: '', sostituzioni: '' }]);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('menu.aggiungi')}
        </Pulsante>
      </fieldset>
    </PannelloModulo>
  );
}
