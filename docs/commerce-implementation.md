# Nexor Launcher — comércio e entrega digital

## Estado atual

A rota pública `/comprar` foi criada como página de apresentação de compra. O checkout permanece desativado intencionalmente: não existe preço confirmado, APK oficial publicado nem credencial Mercado Pago configurada.

## Arquitetura obrigatória antes de ativar vendas

Este repositório está conectado à Lovable. Conforme as regras em `AGENTS.md`, alterações de banco de dados, migrations e secrets devem ser feitas pela Lovable, não manualmente neste repositório.

### Dados

Criar no backend tabelas para:

- `products`: nome, slug, descrição, preço em centavos, moeda, estado ativo e versão atual.
- `product_versions`: versão, caminho privado do APK, nome, tamanho, hash, notas e estado de publicação.
- `customers`: e-mail normalizado.
- `orders`: cliente, produto, snapshot de preço/moeda, status, referência externa, preferência e pagamento Mercado Pago.
- `payment_events`: eventos recebidos e chave idempotente.
- `download_links`: hash do token, pedido, versão, validade e revogação.
- `user_roles` e allowlist de administradores: somente `weltomtavares01@gmail.com`.
- `audit_logs`: trilha de auditoria sem segredos ou tokens em texto puro.

Todas as tabelas privadas devem usar RLS. A autorização administrativa precisa ser verificada no servidor, nunca apenas na interface.

### Pagamento

1. O servidor lê preço e moeda do banco; nunca aceita o valor enviado pelo navegador.
2. Cria pedido pendente e preferência Checkout Pro com `external_reference`.
3. O webhook é apenas um aviso não confiável. O servidor consulta o pagamento diretamente na API autenticada do Mercado Pago.
4. Confere status aprovado, referência, valor e moeda antes de atualizar o pedido.
5. Processa notificações repetidas de forma idempotente.
6. URL de retorno do navegador nunca aprova pedido.

### Download

- Armazenar APK em bucket privado.
- Gerar token aleatório e guardar somente o hash.
- Liberar somente para pedido aprovado e versão publicada.
- Emitir URL assinada de curta duração no servidor.
- Permitir revogar links e bloquear pedidos estornados/contestados.

### Secrets

Configurar `MERCADOPAGO_ACCESS_TOKEN` (ou credencial equivalente do conector) somente no cofre de secrets da Lovable. Nunca adicionar credenciais ao Git, frontend, arquivos de configuração versionados ou logs. Configurar também um provedor de e-mail transacional e remetente verificado para envio de links.

## Checklist para ativação

- [ ] Configurar backend, autenticação e RLS pela Lovable.
- [ ] Criar a conta administrativa por fluxo seguro; não reutilizar senha compartilhada em conversa.
- [ ] Configurar credencial Mercado Pago no cofre de secrets.
- [ ] Definir preço e moeda.
- [ ] Enviar APK oficial e publicar uma versão.
- [ ] Configurar e-mail transacional.
- [ ] Testar pagamentos sandbox, webhooks duplicados, divergência de valor, estorno e expiração de links.
- [ ] Revisar logs e permissões.
- [ ] Ativar vendas somente após aprovação do proprietário.

**Não habilitar checkout real nem publicar links de APK até todos os itens obrigatórios estarem concluídos.**
