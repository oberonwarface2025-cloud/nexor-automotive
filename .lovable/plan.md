# Plano — compra, venda e administração do Nexor Launcher

## Estado atual confirmado

- O projeto usa TanStack Start, React 19, Tailwind CSS 4 e Vitest.
- Existe apenas a página pública `/`, com a apresentação escura e a demonstração interativa do launcher.
- Não há autenticação, banco de dados, armazenamento de arquivos, rotas administrativas, integração de pagamento ou backend configurado.
- Lovable Cloud está disponível, mas ainda não foi habilitado. O Mercado Pago ainda não está conectado e o site não está publicado.
- A página inicial e sua demonstração serão preservadas. A única alteração prevista nela será a entrada para a compra; os textos que dizem que não há APK disponível só serão revistos quando existir um produto real para entregar.

## Arquitetura proposta

```text
Página pública de compra
        ↓
Função server-side de checkout → pedido pending no Lovable Cloud
        ↓
Mercado Pago Checkout Pro
        ↓
Webhook público + retorno do comprador
        ↓
Consulta do pagamento na API do Mercado Pago
        ↓
Validação de pedido, valor, moeda e status → pedido aprovado
        ↓
Link de download temporário → bucket privado → URL assinada de curta duração

Admin → autenticação por e-mail/senha → papel admin → funções protegidas + RLS
```

Não haverá Hotmart. O Mercado Pago será usado por meio do conector Lovable, e toda chamada ao provedor ficará no servidor.

## Páginas

### Área pública

- `/comprar`: apresentação do produto, preço atual, versão publicada, campo de e-mail e botão para o Checkout Pro.
- `/compra/retorno`: estados de processamento, pagamento aprovado, pendente, recusado ou cancelado. A página poderá solicitar uma nova verificação no servidor, mas nunca marcará um pedido como pago com base nos parâmetros da URL.
- `/download/$token`: página de acesso à entrega, com validação do token, do pedido pago, da expiração e da versão disponível.

### Administração

- `/admin/login`: acesso somente por e-mail e senha; sem cadastro público de clientes e sem login social nesta etapa.
- `/admin/reset-password`: recuperação de senha por e-mail, pública e separada da área protegida.
- `/admin`: resumo de vendas, faturamento aprovado, pedidos pendentes, recusados, reembolsos e chargebacks.
- `/admin/pedidos` e `/admin/pedidos/$orderId`: pesquisa, filtros, detalhes do cliente, histórico de pagamento e estado atual.
- `/admin/clientes`: compradores, pedidos associados e histórico de entregas.
- `/admin/produto`: nome, descrição, preço, moeda, disponibilidade e versão atual.
- `/admin/versoes`: upload de APK, notas da versão, publicação, arquivamento e seleção da versão entregue.
- `/admin/downloads`: gerar, reenviar ou revogar links e consultar expiração e uso.
- `/admin/auditoria`: histórico somente de leitura das ações administrativas e dos eventos de pagamento e entrega.

As páginas privadas ficarão sob o layout autenticado do Lovable Cloud. O login e a recuperação de senha ficarão fora desse bloqueio. O papel será verificado novamente em cada função ou rota de servidor.

## Dados e armazenamento

- `products`: nome, slug, descrição, preço em centavos, moeda, status ativo e versão atual.
- `product_versions`: produto, número da versão, caminho privado do arquivo, nome original, tamanho, hash de integridade, notas, status e datas de publicação.
- `customers`: e-mail normalizado e dados mínimos do comprador; não exigirá conta de cliente.
- `orders`: cliente, produto, valor e moeda copiados do produto no momento da compra, status, preference id, payment id, datas e token de acesso à consulta do pedido.
- `payment_events`: identificador único do evento, payment id, status recebido, resultado do processamento, datas e erro técnico seguro. Não registrará credenciais.
- `download_links`: pedido, versão, hash do token, expiração, revogação, último envio e datas.
- `admin_allowlist`: o único e-mail inicialmente autorizado, `weltomtavares01@gmail.com`.
- `user_roles`: relação entre o usuário autenticado e o papel `admin`.
- `audit_logs`: ator, ação, entidade, data e metadados não sensíveis; registro apenas acrescentável, sem edição ou exclusão pelo admin.

Os status internos serão `pending`, `approved`, `rejected`, `cancelled`, `refunded` e `chargeback`, com o valor original do Mercado Pago preservado quando necessário.

Será criado um bucket privado, por exemplo `nexor-apk`, restrito a arquivos APK e sem acesso público. O navegador nunca receberá o caminho permanente do arquivo nem uma URL pública.

## Regras de acesso e RLS

- O proprietário criará a senha diretamente no fluxo seguro de autenticação, com confirmação do e-mail. Nenhuma senha enviada na conversa será reutilizada; ela deve ser considerada comprometida.
- A senha não será salva como secret da aplicação. O provedor de autenticação fará o armazenamento seguro.
- No primeiro cadastro administrativo, um trigger só atribuirá o papel `admin` quando o e-mail autenticado estiver na `admin_allowlist`. Outros e-mails não receberão papel e não acessarão o painel.
- `user_roles` e `admin_allowlist` não poderão ser alteradas pelo navegador. A verificação usará uma função `has_role()` no banco.
- Visitantes não terão acesso direto a pedidos, clientes, eventos, links, auditoria ou arquivos.
- O admin autenticado terá somente as permissões necessárias; operações privilegiadas de pagamento, storage e entrega passarão por funções server-side que validam a sessão e o papel.
- RLS será habilitada em todas as tabelas, com políticas explícitas e sem política pública de escrita.
- O bucket permanecerá privado; upload, leitura administrativa e geração de URL assinada serão feitos no servidor.
- Logs e auditoria não conterão senhas, tokens de acesso, chaves, links completos de download ou payloads sensíveis.

## Funções e rotas server-side

### Compra e confirmação

- `createCheckout`: validar e-mail e produto, buscar preço e moeda no banco, criar o pedido `pending`, gerar a preferência do Checkout Pro e devolver apenas o `init_point`.
- `confirmPayment`: rotina interna usada pelo webhook e pelo retorno; buscar o pagamento na API, localizar o pedido por `external_reference`, comparar valor, moeda e status e executar uma atualização condicional e idempotente.
- `getPurchaseStatus`: consultar somente o estado mínimo do pedido, mediante identificador e token de acesso; no retorno, também procurar um pagamento aprovado por `external_reference`.
- `POST /api/public/mercadopago-webhook`: aceitar somente notificações de pagamento com ID numérico, tratar a notificação como gatilho não confiável e chamar `confirmPayment`.

O conector Mercado Pago não fornece um segredo de assinatura de webhook para este fluxo. Por isso, não será inventada uma validação de cabeçalho: a origem será confirmada pela consulta autenticada do pagamento na API. Se uma assinatura suportada for configurada futuramente, ela será verificada sobre o corpo bruto, sem substituir a consulta à API.

### Administração

- Funções protegidas para métricas, listagem e detalhe de pedidos e clientes.
- Funções protegidas para editar produto/preço, criar e publicar versões e arquivar versões antigas.
- Funções protegidas para reenviar ou revogar links e consultar auditoria.
- Toda alteração relevante registrará ator, data, entidade e resultado na auditoria.

### Entrega

- Após a transição real para `approved`, criar um token aleatório, armazenar somente seu hash e enviar o link ao comprador.
- `GET /api/public/download/$token`: validar token, pedido aprovado, expiração e revogação; gerar uma URL assinada de poucos minutos e redirecionar para ela.
- Reenvio criará um novo link para a versão atual publicada e poderá revogar os links anteriores.
- `refunded` ou `chargeback` só revogarão a entrega quando o payment id corresponder ao pagamento registrado no pedido.

## Mercado Pago

- Conectar a conta pelo conector Mercado Pago do Lovable; não colar access token ou public key no chat ou no código.
- Usar Checkout Pro com `items`, `external_reference` igual ao id do pedido, `notification_url`, `back_urls` e `auto_return: approved`.
- Calcular o valor no servidor a partir do preço salvo; usar centavos no banco e converter para a unidade exigida pelo Mercado Pago somente na chamada.
- Enviar `X-Idempotency-Key` derivado do pedido e da tentativa; nunca usar data ou valor aleatório para essa chave.
- Confirmar a moeda da conta por `users/me` antes de ativar a venda.
- A URL de notificação será enviada em cada preferência. Não será necessário cadastrar um webhook separado nem copiar um segredo de webhook no painel do Mercado Pago.
- URLs previstas:
  - desenvolvimento: `https://project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690-dev.lovable.app/api/public/mercadopago-webhook`
  - produção, após publicar: `https://project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690.lovable.app/api/public/mercadopago-webhook`
- Nunca usar `localhost` nem o domínio `id-preview--*` para notificações ou retorno.

## Secrets e configuração

- `MERCADOPAGO_CONNECTION_KEY`: criada pela vinculação do conector, disponível somente no servidor.
- `LOVABLE_API_KEY`: chave gerenciada pelo Lovable, usada somente pelo servidor no conector.
- `RESEND_API_KEY`: proposta para o envio transacional dos links, caso o provedor Resend seja confirmado na implementação.
- Remetente de e-mail verificado: configuração não secreta, necessária para o reenvio real dos links.

Credenciais de terceiros serão cadastradas pelo formulário seguro em Project Settings → Secrets ou pelo fluxo do conector. Nenhuma credencial será solicitada ou recebida pelo chat. Não serão criados secrets falsos ou placeholders. Não será usada service role key nem senha do banco no código.

## Testes em sandbox

1. Testes automatizados de transição de estados, idempotência, cálculo de valor, expiração de links e autorização por papel.
2. Tentativa de acesso com usuário não autenticado, e-mail não autorizado e papel ausente; todas devem falhar no servidor e na RLS.
3. Criação de preferência em sandbox e compra de teste realizada pelo proprietário com comprador sandbox; nenhum pagamento real será criado para testar a integração.
4. Notificação repetida deve produzir o mesmo resultado sem duplicar e-mail, link ou liberação.
5. `pending`, `rejected` e `cancelled` não podem liberar download.
6. `approved` com valor, moeda ou referência divergentes deve ser rejeitado e auditado.
7. URL de retorno adulterada não pode alterar o pedido; somente a consulta à API pode confirmá-lo.
8. `refunded` e `chargeback` devem revogar a entrega do pagamento correspondente.
9. Link expirado ou revogado deve falhar; reenvio deve usar a versão atual e gerar nova URL temporária.
10. Testes de navegador para compra, retorno, download, dashboard e administração em desktop e celular, além de regressão da página inicial.
11. Revisão de logs e do código para confirmar ausência de senhas, tokens, chaves e links privados.
12. Publicação de uma versão de teste para validar as URLs públicas; ativação em produção somente depois do sandbox.

## Etapas de implementação após aprovação

1. Habilitar Lovable Cloud e vincular o conector Mercado Pago.
2. Criar autenticação, papéis, tabelas, RLS, bucket privado e bootstrap do administrador.
3. Implementar produto, checkout, preferência, webhook e confirmação idempotente.
4. Implementar entrega privada, e-mail transacional e reenvio.
5. Construir o dashboard e as demais páginas administrativas com o visual escuro atual.
6. Executar testes automatizados, sandbox, revisão de segurança e regressão visual.
7. Publicar para o teste de URLs públicas e só então preparar a ativação em produção.

## Dependências para a execução

- Preço inicial e dados reais do produto serão definidos pelo proprietário no painel; não serão inventados.
- O APK real e suas notas de versão serão necessários para testar a entrega.
- O reenvio por e-mail depende de um provedor transacional e de um remetente verificado.
- Esta etapa é somente planejamento: nenhum serviço será habilitado, nenhuma credencial será solicitada e nenhum código será alterado agora.
