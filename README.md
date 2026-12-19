# Folga

Aplicação web pessoal para controlar rendimentos, despesas e dívidas, e para dividir comissões pelas regras que definires. Funciona offline e instala-se no telemóvel e no computador.

- Os dados ficam no aparelho (IndexedDB). A sincronização entre aparelhos é opcional e usa um projeto Supabase próprio (`supabase.sql`).
- A lógica de cálculo está em `src/lib/` e os testes em `testes/`.

```
npm install
npm run dev
npm test
npm run build
```

Cada envio para `main` corre os testes e publica no GitHub Pages.
