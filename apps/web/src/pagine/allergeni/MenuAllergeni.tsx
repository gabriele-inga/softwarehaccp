import { ALLERGENI_UE, type MenuAllergeni as Menu } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMenuAllergeni, useSalvaMenuAllergeni } from '../../api/allergeni.js';
import { queryRicette } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));
const elenco = (c: readonly string[]) => c.map((x) => nomi.get(x) ?? x).join(', ');

interface Voce {
  ricettaId: string;
  sostituzioni: string;
}

/**
 * F-320: menu (carta, banco, vetrina) con il cartello e la scheda allergeni in PDF, con data e
 * versione. Gli allergeni vengono dalle ricette; quando cambiano il menu va ristampato.
 */
export function MenuAllergeni({
  tenantId,
  scrive,
  esporta,
}: {
  tenantId: string;
  scrive: boolean;
  esporta: boolean;
}) {
  const { t } = useTranslation('allergeni');
  const menu = useQuery(queryMenuAllergeni(tenantId));
  const [modifica, setModifica] = useState<Menu | 'nuovo' | null>(null);
  const salva = useSalvaMenuAllergeni(tenantId);
  const elencoMenu = menu.data?.menu ?? [];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titolo-menu-allergeni">
      <h2 id="titolo-menu-allergeni" className="text-xl font-bold">
        {t('menu.titolo')}
      </h2>
      <p className="text-neutro-700">{t('menu.spiegazione')}</p>
      {menu.error ? <AvvisoErrore errore={menu.error} /> : null}
      {menu.data && elencoMenu.length === 0 ? <p>{t('menu.nessuno')}</p> : null}
      {scrive && modifica === null ? (
        <Pulsante
          className="self-start"
          onClick={() => {
            setModifica('nuovo');
          }}
        >
          {t('menu.nuovo')}
        </Pulsante>
      ) : null}
      {modifica !== null ? (
        <EditorMenu
          tenantId={tenantId}
          iniziale={modifica === 'nuovo' ? null : modifica}
          chiudi={() => {
            setModifica(null);
          }}
        />
      ) : null}
      <ul className="flex flex-col gap-3">
        {elencoMenu.map((m) => (
          <li key={m.id} className="flex flex-col gap-2 rounded-lg bg-superficie p-4">
            <h3 className="text-lg font-semibold">
              {m.attivo ? m.nome : t('menu.disattivato', { nome: m.nome })}
            </h3>
            <p className="text-sm text-neutro-700">
              {m.stampatoIl
                ? t('menu.versione', {
                    n: m.versione,
                    data: new Date(m.stampatoIl).toLocaleDateString('it-IT'),
                  })
                : t('menu.maiStampato')}
            </p>
            {m.daRistampare ? (
              <p className="font-medium text-stato-critico" role="status">
                {t('menu.daRistampare')}
              </p>
            ) : null}
            {m.piatti.length === 0 ? <p className="text-sm">{t('menu.vuoto')}</p> : null}
            <ul className="flex flex-col gap-1 text-sm">
              {m.piatti.map((p) => (
                <li key={p.ricettaId}>
                  <strong>{p.completo ? p.nome : t('incompleta', { nome: p.nome })}</strong>
                  {': '}
                  {p.contiene.length > 0 ? elenco(p.contiene) : t('menu.nessunAllergene')}
                  {p.tracce.length > 0
                    ? ` · ${t('menu.tracce', { elenco: elenco(p.tracce) })}`
                    : ''}
                  {p.sostituzioni ? ` · ${t('menu.sostituzioni', { testo: p.sostituzioni })}` : ''}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-4">
              {esporta ? (
                <>
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={{
                      tipo: 'allergeni_menu',
                      menuId: m.id,
                      formatoAllergeni: 'cartello',
                    }}
                    etichetta={t('menu.cartello')}
                    etichettaAccessibile={t('menu.cartelloDi', { nome: m.nome })}
                  />
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={{ tipo: 'allergeni_menu', menuId: m.id, formatoAllergeni: 'scheda' }}
                    etichetta={t('menu.scheda')}
                    etichettaAccessibile={t('menu.schedaDi', { nome: m.nome })}
                  />
                </>
              ) : null}
              {scrive ? (
                <>
                  <button
                    type="button"
                    className="min-h-tocco underline"
                    aria-label={t('menu.modificaDi', { nome: m.nome })}
                    onClick={() => {
                      setModifica(m);
                    }}
                  >
                    {t('menu.modifica')}
                  </button>
                  <button
                    type="button"
                    className="min-h-tocco underline"
                    disabled={salva.isPending}
                    onClick={() => {
                      salva.mutate({ id: m.id, attivo: !m.attivo });
                    }}
                  >
                    {m.attivo ? t('menu.disattiva') : t('menu.riattiva')}
                  </button>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    </section>
  );
}

function EditorMenu({
  tenantId,
  iniziale,
  chiudi,
}: {
  tenantId: string;
  iniziale: Menu | null;
  chiudi: () => void;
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
  const [errore, setErrore] = useState<string | null>(null);
  const disponibili = ricette.data?.ricette ?? [];
  const cambia = (i: number, v: Partial<Voce>) => {
    setVoci((x) => x.map((y, j) => (j === i ? { ...y, ...v } : y)));
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    const scelte = voci.filter((v) => v.ricettaId !== '');
    if (nome.trim() === '') {
      setErrore(t('menu.nomeObbligatorio'));
      return;
    }
    if (new Set(scelte.map((v) => v.ricettaId)).size !== scelte.length) {
      setErrore(t('menu.doppio'));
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
      { onSuccess: chiudi },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4"
      aria-label={iniziale ? t('menu.modificaDi', { nome: iniziale.nome }) : t('menu.nuovo')}
    >
      <Campo
        etichetta={t('menu.nome')}
        value={nome}
        maxLength={120}
        errori={errore === t('menu.nomeObbligatorio') ? [errore] : undefined}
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
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('menu.piatti')}</legend>
        {voci.map((v, i) => {
          const n = i + 1;
          return (
            <div key={i} className="flex flex-col gap-2 rounded-md bg-neutro-50 p-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t('menu.piatto', { n })}</span>
                <select
                  className={classeSelect}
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
                </select>
              </label>
              <Campo
                etichetta={t('menu.sostituzioniDi', { n })}
                aiuto={t('menu.aiutoSostituzioni')}
                value={v.sostituzioni}
                maxLength={300}
                onChange={(e) => {
                  cambia(i, { sostituzioni: e.target.value });
                }}
              />
              <button
                type="button"
                className="min-h-tocco self-start underline"
                onClick={() => {
                  setVoci((x) => x.filter((_, j) => j !== i));
                }}
              >
                {t('menu.togli', { n })}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="min-h-tocco self-start underline"
          onClick={() => {
            setVoci((x) => [...x, { ricettaId: '', sostituzioni: '' }]);
          }}
        >
          {t('menu.aggiungi')}
        </button>
      </fieldset>
      {errore && errore !== t('menu.nomeObbligatorio') ? (
        <p className="text-stato-critico" role="alert">
          {errore}
        </p>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <div className="flex flex-wrap gap-3">
        <Pulsante type="submit" disabled={salva.isPending}>
          {t('menu.salva')}
        </Pulsante>
        <button type="button" className="min-h-tocco underline" onClick={chiudi}>
          {t('menu.annulla')}
        </button>
      </div>
    </form>
  );
}
