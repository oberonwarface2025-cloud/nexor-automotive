# Mercado Pago — Nexor Launcher

O checkout é executado no servidor pelas Supabase Edge Functions. O Access Token nunca deve ser colocado no frontend, em variáveis VITE_* ou no repositório.

## Projeto correto

O frontend de pagamentos e as Edge Functions usam o projeto Supabase:

\`ycextgdtqwafdzmbthci\`

O projeto Lovable Cloud usado pelo restante do site possui configuração própria no arquivo .env. Não use o identificador do Lovable Cloud como destino de deploy das funções de pagamento.

## Funções

- \`create-checkout\`: cria o pedido e a cobrança Pix ou Checkout Pro. A ação \`refresh_pix\` recupera o QR Code do mesmo pagamento e não cria outra cobrança.
- \`mercadopago-webhook\`: consulta o pagamento diretamente na API do Mercado Pago, confere pedido, valor e moeda e atualiza o pedido de forma idempotente.
- \`order-access\`: confere o token individual do pedido e, somente após aprovação, cria um link assinado de 15 minutos para o APK privado.

## Segredos no projeto Supabase

No painel do projeto Supabase \`ycextgdtqwafdzmbthci\`, abra Edge Functions → Secrets e configure:

- \`MERCADOPAGO_ACCESS_TOKEN\`: Access Token da aplicação Mercado Pago.
- \`APP_URL\`: URL HTTPS publicada do site, por exemplo \`https://nexorlauncher.lovable.app\`.
- \`MERCADOPAGO_WEBHOOK_SECRET\`: chave secreta de Webhooks gerada em Mercado Pago → Suas integrações → Webhooks.

\`SUPABASE_URL\` e \`SUPABASE_SERVICE_ROLE_KEY\` são fornecidas pelo ambiente Supabase das Edge Functions. Nunca coloque a service role key no navegador.

## Publicação automática

O workflow \`.github/workflows/deploy-supabase-functions.yml\` publica as quatro Edge Functions exclusivamente no projeto \`ycextgdtqwafdzmbthci\`. Configure somente o segredo \`SUPABASE_ACCESS_TOKEN\` no GitHub Actions. O identificador do projeto está fixado e validado no workflow para evitar deploy no projeto errado.

## Webhook no Mercado Pago

Configure a URL:

\`https://ycextgdtqwafdzmbthci.supabase.co/functions/v1/mercadopago-webhook\`

Habilite o evento Pagamentos e configure a chave de assinatura correspondente em \`MERCADOPAGO_WEBHOOK_SECRET\`.

## Verificação antes de vender

1. Confira que as três funções de checkout, webhook e acesso estão publicadas no projeto acima.
2. Faça um Pix de teste, confirme que o QR Code aparece, copie o código e pague.
3. Confirme que o pedido passa a approved e a versão oficial é liberada.
4. Só então use credenciais de produção para vendas reais.

A publicação de arquivos no GitHub não substitui a confirmação do sucesso do workflow de deploy e do teste real de pagamento.
