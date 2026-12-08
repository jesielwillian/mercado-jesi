# Recuperação de senha dos entregadores — Mercado Jesi

## Fluxo implementado

1. Na tela de login da central, o entregador clica em **Esqueceu a senha?**.
2. Informa o telefone cadastrado no perfil de entregador (com DDD).
3. O Supabase procura uma única conta de entregador ativa com esse telefone e registra uma solicitação pendente.
4. O sistema envia um aviso para `jesielwillianvieira1989@gmail.com` por meio do Resend.
5. No painel administrativo, em **Entregadores**, a solicitação aparece em **Solicitações de nova senha**.
6. O administrador clica em **Autorizar e gerar senha**, copia a senha temporária e a entrega ao entregador por WhatsApp ou outro canal seguro.
7. No login seguinte, o entregador precisa cadastrar uma senha pessoal antes de acessar as entregas.

Por segurança, o sistema não envia senha por e-mail. O telefone é usado para localizar a conta, pois os e-mails dos entregadores podem ser fictícios.

## 1. Aplicar a migration

No Supabase Dashboard, abra **SQL Editor**, crie uma consulta e execute o conteúdo completo do arquivo:

`supabase/migrations/0040_delivery_password_requests.sql`

Ela cria a tabela de solicitações, o índice para impedir pedidos pendentes duplicados e a política que permite somente a usuários ativos com perfil `owner` ou `admin` consultar a lista.

## 2. Configurar o envio de e-mail

No Supabase Dashboard, acesse **Edge Functions → Secrets** e confirme que existem:

- `RESEND_API_KEY`: sua chave privada da conta Resend (começa normalmente com `re_`).
- `EMAIL_FROM`: remetente de e-mail aprovado/verificado no Resend, por exemplo `Mercado Jesi <pedidos@seudominio.com.br>`.
- `SITE_URL` ou `CORS_ALLOWED_ORIGIN`: origem HTTPS do site publicado, para o CORS compartilhado.

Se `RESEND_API_KEY` e `EMAIL_FROM` já estiverem configurados para as notificações de pedidos, não é necessário criar outros valores. O endereço de destino do aviso está definido no código como `jesielwillianvieira1989@gmail.com`.

**Importante:** o Resend exige que o domínio/remetente usado em `EMAIL_FROM` esteja verificado na conta. Não use o endereço Gmail do administrador como remetente se ele não estiver autorizado no Resend.

## 3. Publicar as Edge Functions

Na pasta raiz do projeto, com o Supabase CLI autenticado e o projeto vinculado, execute:

```bash
npx supabase functions deploy request-delivery-password --project-ref flnbpysrsjlbnnsvhrpp
npx supabase functions deploy reset-delivery-password --project-ref flnbpysrsjlbnnsvhrpp
```

A função `request-delivery-password` é pública porque o entregador ainda não está autenticado na tela de login. Ela valida o telefone, limita solicitações repetidas e não revela se um telefone está cadastrado. A função administrativa continua exigindo sessão válida de administrador/proprietário.

## 4. Publicar o site

Depois de aplicar a migration e publicar as duas funções, envie os arquivos do projeto ao GitHub para a Vercel publicar a nova versão.

## Verificações realizadas

- Sintaxe dos arquivos JavaScript em `assets/js`: aprovada.
- Testes automatizados: **18 de 18 passaram**. O teste do service worker foi alinhado à versão `mercado-jesi-shell-v13` já usada pelo projeto.
- Verificação dos arquivos: nenhum marcador de conflito do Git (`<<<<<<<`, `=======`, `>>>>>>>`) encontrado.
- A função `reset-delivery-password` foi configurada para tratar o preflight CORS e validar a sessão e a permissão do administrador dentro da própria função.
- As chamadas reais ao Resend, a migration no banco e o deploy das Edge Functions precisam ser concluídos no projeto Supabase; não foram executados a partir deste pacote.
