# Nexor Launcher — vendas, pagamentos e entrega

## Objetivo

O site e o painel administrativo são mantidos diretamente neste repositório. A integração de dados será feita posteriormente com um projeto Supabase independente, sem depender do editor Lovable.

## O que já existe no código

- Página pública de vendas em `/comprar`, com descrição do produto, captura visual do e-mail e estado de checkout.
- Atalho de compra na navegação da página inicial.
- Tela de acesso administrativo em `/admin/login`.
- Estrutura visual do painel em `/admin`, com áreas previstas para pedidos, clientes, produto, versões, downloads, relatórios e configurações.
- Nenhum pagamento ou pedido fictício é criado. Os indicadores aparecem vazios até existir uma fonte de dados real.

## O que falta para operação real

As telas atuais são a camada de interface. O checkout e o painel ainda não devem ser anunciados como operacionais. Para ativar vendas, conectar:

1. Supabase Auth para autenticação e sessões administrativas.
2. Supabase Postgres para pedidos, clientes, produtos, pagamentos e auditoria.
3. Supabase Storage em bucket privado para o APK.
4. Mercado Pago Checkout Pro com criação de preferência exclusivamente no servidor.
5. Webhook Mercado Pago com validação e consulta do pagamento na API oficial.
6. Serviço de e-mail para enviar confirmação e link de download.

## Modelo de dados sugerido

- `products`: nome, slug, descrição, preço em centavos, moeda, estado ativo e versão atual.
- `product_versions`: versão, caminho privado do APK, nome, tamanho, hash SHA-256, notas e estado de publicação.
- `customers`: e-mail normalizado.
- `orders`: cliente, produto, snapshot de preço/moeda, status, referência externa, preferência e pagamento Mercado Pago.
- `payment_events`: eventos recebidos, payload mínimo necessário e chave idempotente.
- `download_links`: hash do token, pedido, versão, validade, quantidade de usos e revogação.
- `user_roles` e allowlist de administradores: acesso exclusivo ao e-mail administrativo autorizado.
- `audit_logs`: trilha de auditoria sem segredos ou tokens.

## Fluxo de pagamento obrigatório

1. O comprador informa o e-mail na página de vendas.
2. O servidor valida o produto ativo e lê o preço vigente do banco.
3. O servidor cria um pedido pendente e uma preferência do Mercado Pago. O navegador nunca recebe o Access Token.
4. O comprador é redirecionado ao checkout hospedado pelo Mercado Pago.
5. O webhook recebe a notificação e consulta o pagamento na API oficial usando a credencial privada.
6. O servidor confere status aprovado, valor, moeda, referência externa e vínculo com o pedido.
7. A confirmação é idempotente: notificações repetidas não podem duplicar pedidos nem downloads.
8. Só depois da confirmação, o sistema cria um token aleatório de uso limitado e validade curta.
9. O endpoint de download valida o token e entrega uma URL assinada de curta duração do bucket privado.
10. O painel apresenta o estado real do pedido e registra as ações administrativas.

Nunca confiar apenas em parâmetros de retorno do navegador, no status enviado pelo frontend ou em um webhook sem consulta à API do Mercado Pago.

## Variáveis de ambiente futuras

- `MERCADOPAGO_ACCESS_TOKEN` — segredo privado, somente no servidor.
- `MERCADOPAGO_WEBHOOK_SECRET` — segredo para validar assinatura, se habilitado no produto Mercado Pago.
- `APP_BASE_URL` — URL pública do site para retorno e notificações.
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` — pode ser usada no cliente com RLS correta.
- `SUPABASE_SERVICE_ROLE_KEY` — somente no servidor; nunca expor em variáveis `VITE_*`.
- Credenciais do provedor de e-mail — somente no servidor.

## Segurança administrativa

- Não armazenar senhas em código, arquivos versionados ou variáveis públicas.
- Não criar uma senha fixa no frontend.
- Permitir login apenas ao administrador autorizado por regra verificada no servidor.
- Aplicar RLS às tabelas e validar o papel administrativo em cada operação protegida.
- Armazenar APK em bucket privado; nunca em diretório público do site.
- Registrar alterações de preço, publicação de versões, reenvio de links e revogações.

## Ativação

O preço final, o APK oficial e as credenciais do Mercado Pago ainda precisam ser definidos/configurados. Até lá, o botão de pagamento permanece desativado de propósito. Não publicar como venda funcional antes de testar pagamento aprovado, recusado, pendente, webhook repetido, reembolso e download expirado.
