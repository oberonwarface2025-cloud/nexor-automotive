# Mercado Pago — Nexor Launcher

O checkout é executado no servidor pelas Supabase Edge Functions. O Access Token nunca deve ser colocado no frontend, em variáveis `VITE_*` ou no repositório.

## Funções

- `create-checkout`: cria o pedido no Supabase e inicia Pix ou Checkout Pro (cartão).
- `mercadopago-webhook`: consulta o pagamento diretamente na API do Mercado Pago, confere pedido, valor e moeda e atualiza o pedido de forma idempotente.
- `order-access`: confere o token individual do pedido e, somente após aprovação, cria um link assinado de 15 minutos para o APK privado.

## Segredos no projeto Supabase

No painel do projeto Supabase, abra **Edge Functions → Secrets** e cadastre:

- `MERCADOPAGO_ACCESS_TOKEN`: Access Token da aplicação Mercado Pago (use credencial de teste para homologar e credencial de produção quando for vender).
- `APP_URL`: URL HTTPS pública do site, por exemplo o domínio publicado da Nexor.
- `MERCADOPAGO_WEBHOOK_SECRET`: chave secreta de Webhooks gerada em Mercado Pago → Suas integrações → Webhooks. Recomendado para validar a assinatura `x-signature`.

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidas pelo ambiente Supabase das Edge Functions. Não copie a service role key para o navegador.

## Publicar as funções

Com o Supabase CLI autenticado e o projeto vinculado (project ref: `ttqohtzjyguaovnzcide`), execute:

```bash
supabase functions deploy create-checkout --project-ref ttqohtzjyguaovnzcide
supabase functions deploy mercadopago-webhook --project-ref ttqohtzjyguaovnzcide
supabase functions deploy order-access --project-ref ttqohtzjyguaovnzcide
```

O arquivo `supabase/config.toml` já desativa a exigência de JWT para essas três funções públicas. A autorização de consulta do pedido é feita pelo token aleatório individual, armazenado apenas como hash.

## Configurar o webhook no Mercado Pago

A URL de notificação é enviada automaticamente ao criar a cobrança:

`https://ttqohtzjyguaovnzcide.supabase.co/functions/v1/mercadopago-webhook`

No painel Mercado Pago, habilite o evento **Pagamentos** para essa URL e configure a chave de assinatura como `MERCADOPAGO_WEBHOOK_SECRET`.

## Antes de vender

1. Publique as três Edge Functions no projeto Supabase.
2. Cadastre os segredos acima no ambiente de Edge Functions.
3. Faça um pagamento de teste Pix e outro com cartão de teste.
4. Confirme no painel que o pedido só passa a aprovado após consulta do pagamento no Mercado Pago e que o link de download funciona.
5. Só então troque para o Access Token de produção.

A atualização do repositório, por si só, não publica as Edge Functions no Supabase. Não anuncie o checkout como operacional até concluir o deploy e os testes.
