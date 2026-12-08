# Recuperação de senha dos entregadores — Mercado Jesi

## Como funciona
1. O entregador informa o telefone cadastrado na tela da central de entregas.
2. A Edge Function `request-delivery-password` valida o telefone e registra a solicitação na tabela `delivery_password_requests`.
3. O administrador abre **Painel administrativo → Entregadores** e clica em **Atualizar** para consultar solicitações pendentes.
4. Em **Autorizar e gerar senha**, o painel gera uma senha temporária e salva uma cópia protegida para recuperação pelo painel. Copie e envie ao entregador por WhatsApp ou outro canal seguro.
5. Se fechar a janela antes de copiar, abra **Histórico de senhas temporárias** e clique em **Recuperar senha**.
6. Depois de enviar, clique em **Marcar como enviada**. A solicitação continua no histórico.
7. No próximo acesso, o entregador deverá cadastrar uma senha pessoal.

## Configuração no Supabase
- Aplique as migrations `0040_delivery_password_requests.sql` e `0041_delivery_password_history.sql` no SQL Editor do Supabase, nesta ordem (cole o conteúdo SQL, não o nome dos arquivos).
- Publique as Edge Functions `request-delivery-password` e `reset-delivery-password`.
- A função `request-delivery-password` não depende de Resend, `RESEND_API_KEY`, `EMAIL_FROM` ou domínio próprio.
- Não remova `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` do ambiente das Edge Functions.

## Observações
- A lista no painel mostra apenas solicitações com status `pending`.
- O botão **Atualizar** busca as solicitações diretamente no Supabase.
- A resposta exibida ao entregador é genérica para não revelar se um telefone está ou não cadastrado.
- Uma solicitação pendente por entregador é garantida pelo índice único da migration.


## Publicação da atualização do histórico
- Publique novamente a Edge Function: `supabase functions deploy reset-delivery-password`.
- A tabela `delivery_password_credentials` não concede leitura ao navegador; somente a Edge Function com service role pode recuperar as senhas.
