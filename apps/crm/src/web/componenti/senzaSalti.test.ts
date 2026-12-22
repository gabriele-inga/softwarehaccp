// @vitest-environment jsdom
import { notifyManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ID_CONTENUTO, senzaSalti } from './senzaSalti.js';

const smette = vi.spyOn(MutationObserver.prototype, 'disconnect');

beforeEach(() => {
  smette.mockClear();
  // Come in Firefox: i fotogrammi possono scattare subito, prima del ridisegno.
  vi.stubGlobal('requestAnimationFrame', (fai: FrameRequestCallback) => {
    fai(0);
    return 0;
  });
  document.body.innerHTML = `<main id="${ID_CONTENUTO}"><section><h2>Note</h2><textarea></textarea>
    <ul><li><button>Modifica</button></li></ul></section></main>`;
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** L'altro elimina la riga con il focus; `intanto` succede dopo il cambio e prima del ridisegno. */
async function eliminata(intanto: () => void = () => undefined) {
  const client = new QueryClient();
  client.setQueryData(['note'], ['una']);
  const osservatore = new QueryObserver(client, { queryKey: ['note'], enabled: false });
  // Come fa React: ridisegna quando arriva l'avviso di TanStack Query, non durante il cambio.
  const smetti = osservatore.subscribe(
    notifyManager.batchCalls(() => {
      queueMicrotask(() => {
        document.querySelector('li')?.remove();
      });
    }),
  );
  document.querySelector('button')?.focus();
  senzaSalti(() => {
    client.setQueryData(['note'], []);
  });
  expect(document.querySelector('li')).not.toBeNull();
  expect(smette).not.toHaveBeenCalled();
  intanto();
  await vi.waitFor(() => {
    expect(document.querySelector('li')).toBeNull();
    // Non resta acceso nessun osservatore.
    expect(smette).toHaveBeenCalledTimes(1);
  });
  smetti();
  client.clear();
}

it('il ridisegno arriva dopo i due fotogrammi: il focus va al titolo della sezione', async () => {
  await eliminata();
  expect(document.activeElement).toBe(document.querySelector('h2'));
});

it('chi intanto ha spostato il focus resta dov’è', async () => {
  const campo = document.querySelector('textarea');
  await eliminata(() => {
    campo?.focus();
  });
  expect(document.activeElement).toBe(campo);
});
