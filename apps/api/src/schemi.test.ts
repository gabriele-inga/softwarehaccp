/** OpenAPI generato dagli schemi Zod e serializzazione delle risposte (F-007). */
import Fastify from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { OpenAPIV3_1 } from 'openapi-types';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildApp } from './app.js';
import { gestoreErrori } from './errori.js';
import { PERCORSO_DOCUMENTAZIONE, usaSchemiZod } from './schemi.js';

// Le rotte non vengono eseguite: bastano dipendenze fittizie per generare il documento.
const dipendenze = {
  db: {} as never,
  auth: {} as never,
  chiaveDueFattori: Buffer.alloc(32),
  archivio: {} as never,
};

describe('documentazione OpenAPI', () => {
  const conDocs = buildApp({ ...dipendenze, documentazione: true });
  const senzaDocs = buildApp(dipendenze);
  afterAll(async () => {
    await conDocs.close();
    await senzaDocs.close();
  });

  it('è generata dagli schemi delle rotte', async () => {
    const res = await conDocs.inject({ method: 'GET', url: `${PERCORSO_DOCUMENTAZIONE}/json` });
    expect(res.statusCode).toBe(200);
    const doc = res.json<OpenAPIV3_1.Document>();
    expect(doc.openapi).toBe('3.1.0');
    const percorsi = Object.keys(doc.paths ?? {});
    expect(percorsi).toEqual(
      expect.arrayContaining([
        '/api/v1/auth/registrazione',
        '/api/v1/auth/login',
        '/api/v1/auth/logout',
        '/api/v1/me',
        '/api/v1/t/{tenantId}/contesto',
      ]),
    );
    expect(percorsi).not.toContain('/api/v1/ping');
    expect(Object.keys(doc.components?.schemas ?? {})).toEqual(
      expect.arrayContaining(['Errore', 'Utente', 'MembershipAttiva', 'Contesto']),
    );

    const login = doc.paths?.['/api/v1/auth/login']?.post;
    const corpo = login?.requestBody as OpenAPIV3_1.RequestBodyObject | undefined;
    const schema = corpo?.content['application/json']?.schema as OpenAPIV3_1.SchemaObject;
    expect(schema.required).toEqual(expect.arrayContaining(['email', 'password']));
    expect(Object.keys(login?.responses ?? {})).toEqual(expect.arrayContaining(['200', '401']));

    const parametri = doc.paths?.['/api/v1/t/{tenantId}/contesto']?.get?.parameters;
    expect(parametri).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'tenantId', in: 'path' })]),
    );
  });

  it("serve l'interfaccia HTML", async () => {
    const res = await conDocs.inject({ method: 'GET', url: `${PERCORSO_DOCUMENTAZIONE}/` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  it('non esiste se disabilitata', async () => {
    for (const url of [PERCORSO_DOCUMENTAZIONE, `${PERCORSO_DOCUMENTAZIONE}/json`]) {
      const res = await senzaDocs.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(404);
    }
  });
});

describe('schemi Zod nelle rotte', () => {
  const app = Fastify();
  app.setErrorHandler(gestoreErrori);
  usaSchemiZod(app);
  const risposta = z.object({ id: z.string(), nome: z.string() });
  const conProvider = app.withTypeProvider<ZodTypeProvider>();
  conProvider.post(
    '/eco',
    {
      schema: {
        body: z.object({ nome: z.string().trim().min(1), quantita: z.number().int() }),
        response: { 200: risposta },
      },
    },
    (req) => ({ id: 'x', nome: req.body.nome, segreto: 'non deve uscire' }),
  );
  app.get('/rotta', { schema: { response: { 200: risposta } } }, () => ({ id: 1 }));
  afterAll(() => app.close());

  it("passa all'handler il dato trasformato e toglie i campi non dichiarati dalla risposta", async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/eco',
      payload: { nome: '  Mario  ', quantita: 2 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: 'x', nome: 'Mario' });
  });

  it('input non valido ⇒ 400 VALIDAZIONE con gli errori per campo', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/eco',
      payload: { nome: ' ', quantita: 1.5 },
    });
    expect(res.statusCode).toBe(400);
    const corpo = res.json<{ errore: { codice: string; dettagli: Record<string, string[]> } }>();
    expect(corpo.errore.codice).toBe('VALIDAZIONE');
    expect(Object.keys(corpo.errore.dettagli).sort()).toEqual(['nome', 'quantita']);
  });

  it('risposta che non rispetta lo schema ⇒ 500 generico', async () => {
    const res = await app.inject({ method: 'GET', url: '/rotta' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      errore: { codice: 'ERRORE_INTERNO', messaggio: 'Si è verificato un errore imprevisto' },
    });
  });
});
