import { useTranslation } from 'react-i18next';

/** Ruolo su tutte le sedi oppure su quelle scelte (almeno una). */
export function SceltaSedi({
  sedi,
  tutte,
  scelte,
  onTutte,
  onScelte,
}: {
  sedi: readonly { id: string; nome: string }[];
  tutte: boolean;
  scelte: readonly string[];
  onTutte: (v: boolean) => void;
  onScelte: (v: string[]) => void;
}) {
  const { t } = useTranslation('persone');
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-medium">{t('sedi')}</legend>
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={tutte}
          onChange={(e) => {
            onTutte(e.target.checked);
          }}
        />
        <span>{t('tutteLeSedi')}</span>
      </label>
      {tutte
        ? null
        : sedi.map((s) => (
            <label key={s.id} className="flex min-h-tocco items-center gap-3 pl-6">
              <input
                type="checkbox"
                className="size-5"
                checked={scelte.includes(s.id)}
                onChange={(e) => {
                  onScelte(e.target.checked ? [...scelte, s.id] : scelte.filter((x) => x !== s.id));
                }}
              />
              <span>{s.nome}</span>
            </label>
          ))}
    </fieldset>
  );
}
