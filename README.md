# Folga

Aplicação web pessoal para controlar rendimentos, despesas e dívidas, e para dividir comissões pelas regras que definires. Funciona offline e instala-se no telemóvel e no computador.

- Os dados ficam no aparelho (IndexedDB). A sincronização entre aparelhos é opcional e usa um projeto Supabase próprio (`supabase.sql`).
- A lógica de cálculo está em `src/lib/` e os testes em `testes/`.
- Várias pessoas: cada uma tem o seu documento, com `perfil` (modo simples ou normal, modelo, módulos, lembrete) e `fontes` (rendimentos previstos). Documentos antigos ficam no modelo avançado, com tudo ligado.
- Família (convites, ajudantes, pedidos de ajuda, notificações): `supabase-familia.sql`, a correr depois de `supabase.sql`, e a função `supabase/functions/avisar`.
- As regras dos lembretes estão em `supabase/functions/_shared/lembretes.ts`, partilhadas pela app e pela função.
- Google Play (mais tarde): `docs/google-play.md`.

```
npm install
npm run dev
npm test
npm run build
```

Cada envio para `main` corre os testes e publica no GitHub Pages.
