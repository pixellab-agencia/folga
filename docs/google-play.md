# Publicar a Folga na Google Play (fase 6)

A Folga é uma PWA. Para a loja, embrulha-se a mesma webapp numa Trusted Web Activity (TWA): cada publicação no site chega logo à app da loja.

## O que é preciso antes
1. **Domínio próprio** (ex.: `folga.pt`) apontado para o GitHub Pages, com HTTPS. A ligação app ↔ site prova-se com `/.well-known/assetlinks.json` na raiz desse domínio, por isso não serve `pixellab-agencia.github.io/folga/`.
2. **Conta de programador Google Play**: taxa única de 25 USD e verificação de identidade.
3. **Supabase Pro** (25 USD/mês) quando houver público, para o projeto não pausar.
4. **Política de privacidade** pública: `public/privacidade.html` (preencher o contacto antes de publicar) e revisão por um jurista.

## Gerar a app
```
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://<domínio>/manifest.webmanifest
bubblewrap build
```
- Nome do pacote sugerido: `pt.folga.app`. Guardar a chave de assinatura (`android.keystore`) e a palavra-passe num sítio seguro: sem ela não se publicam atualizações.
- Copiar a impressão digital SHA-256 que o Bubblewrap mostra (e a da "App signing key" da Play Console) para `public/.well-known/assetlinks.json`.

## Teste fechado obrigatório
Contas pessoais novas: pelo menos 12 testadores inscritos durante 14 dias seguidos antes de pedir acesso à produção. A família e os amigos que já usam a webapp servem.

## Declarações da loja
- Segurança dos dados: e-mail (conta), dados financeiros introduzidos pela pessoa; encriptados em trânsito; a pessoa pode pedir para apagar (botão «Apagar a conta» nas Definições).
- Funcionalidades financeiras: app de orçamento pessoal; não empresta dinheiro nem acede a contas bancárias.
- Classificação etária: questionário normal (sem conteúdo sensível).
