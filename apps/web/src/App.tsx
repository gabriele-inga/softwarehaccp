import { formattaData } from '@haccp/shared';

// Pagina segnaposto: shell, i18n e layout arrivano con F-006.
export function App() {
  return (
    <main>
      <h1>Registri HACCP</h1>
      <p>Ambiente di sviluppo attivo — {formattaData(new Date())}</p>
    </main>
  );
}
