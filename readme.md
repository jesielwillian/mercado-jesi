# Mercado Jesi

Aplicação web de comércio local para apresentar o catálogo do Mercado Jesi, receber pedidos e oferecer uma área administrativa para acompanhar a operação da loja. O projeto combina uma vitrine responsiva, módulos de gestão, integração com Supabase e recursos de checkout, entrega e rastreamento.

> **Objetivo:** reunir a experiência de compra do cliente e as principais rotinas operacionais em uma aplicação web única, com interface adaptável a desktop, tablet e celular.

## Visão geral

### Vitrine e experiência do cliente

- Catálogo de produtos e categorias com busca.
- Sacola persistida no navegador entre visitas.
- Checkout integrado a uma Edge Function, com validação de preço e estoque no servidor.
- Formulário de contato e envio de mensagens para o painel administrativo.
- Consulta de pedido e acompanhamento público por código de rastreamento.
- Interface responsiva e recursos de PWA para instalação e cache do shell estático.

### Painel administrativo

- Autenticação de equipe com Supabase Auth e autorização baseada em perfil/RLS.
- Visão geral com indicadores consultados dos dados reais.
- Gestão de produtos, categorias, imagens e estoque.
- Gestão de pedidos, clientes, fornecedores, mensagens e configurações.
- Ponto de venda (PDV), abertura e fechamento de caixa.
- Operações avançadas: compras, recebimento, lotes e validade, quadro de separação, código de barras, etiquetas e fidelidade.
- Gestão de entregadores e acompanhamento de entregas.

### Entrega e rastreamento

- Área dedicada ao entregador.
- Compartilhamento de posição GPS durante a entrega.
- Página pública `rastreamento.html` para acompanhar o pedido com código secreto.
- Atualização automática de status e posição, respeitando as validações implementadas no banco.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Interface | HTML5, CSS3 e JavaScript ES Modules |
| Estilização | CSS responsivo, Grid, Flexbox e variáveis CSS |
| Backend e banco | Supabase (PostgreSQL, Auth, RLS, Storage e Realtime) |
| Operações server-side | Supabase Edge Functions e RPCs SQL |
| Pagamentos | Mercado Pago Checkout Pro |
| Mapas | OpenStreetMap |
| PWA | Web App Manifest e Service Worker |
| Testes | Node.js Test Runner |

## Estrutura do projeto

```text
mercado-jesi/
├── admin/
│   ├── dashboard.html       # Painel administrativo
│   └── index.html           # Login da equipe
├── assets/
│   ├── css/                 # Estilos da loja, painel e entregador
│   ├── imagens/             # Logo, favicon e imagens da interface
│   └── js/                  # Módulos da aplicação
├── entregador/
│   └── index.html           # Entrada da área do entregador
├── supabase/
│   ├── functions/           # Edge Functions
│   ├── migrations/          # Migrações SQL versionadas
│   └── config.toml          # Configuração local do Supabase
├── tests/                   # Testes automatizados
├── index.html               # Vitrine pública
├── entregador.html          # Área do entregador
├── rastreamento.html        # Rastreamento público
├── manifest.webmanifest     # Metadados do PWA
├── sw.js                    # Service Worker
├── vercel.json              # Rotas e cabeçalhos de implantação
└── readme.md                # Documentação do projeto
```

## Executar localmente

O projeto utiliza módulos JavaScript e recursos que precisam ser servidos por HTTP. **Não abra os arquivos diretamente com `file://`.**

### Opção 1 — Live Server

1. Abra a pasta do projeto no Visual Studio Code.
2. Inicie a extensão Live Server a partir de `index.html`.
3. Acesse o endereço HTTP exibido pela extensão.

### Opção 2 — servidor local

Com Node.js instalado:

```bash
npx serve .
```

Acesse o endereço informado no terminal, normalmente `http://localhost:3000`.

## Configuração do Supabase

O frontend utiliza a URL do projeto e uma chave pública (`publishable`/`anon`) em `assets/js/config.js`. Esses valores são destinados ao cliente; a segurança dos dados deve ser garantida por RLS, validações no banco e funções server-side.

1. Configure o projeto Supabase e confira os valores em `assets/js/config.js`.
2. Faça backup do banco remoto antes de atualizar o schema.
3. Confira quais migrações já foram aplicadas.
4. Aplique **somente as migrações pendentes**, respeitando a sequência em `supabase/migrations/`.
5. Configure autenticação, perfis da equipe, políticas RLS e políticas do Storage.
6. Valide o fluxo com contas de cada perfil em ambiente de homologação.

As migrações SQL estão versionadas na pasta `supabase/migrations`. O projeto inclui alterações para catálogo, mensagens, PDV/caixa, estoque, checkout, pedidos, operações avançadas, notificações e rastreamento. Não reaplique migrações que já constem como executadas no projeto remoto.

### Segurança obrigatória

- Nunca coloque `service_role`, tokens privados ou segredos em `assets/js`, HTML, CSS ou qualquer arquivo entregue ao navegador.
- Mantenha as chaves privadas exclusivamente nos Secrets das Edge Functions.
- Não confie em preço, desconto, estoque, total de pedido ou permissões enviados pelo navegador.
- Operações financeiras e alterações críticas devem continuar validadas por RPCs transacionais ou Edge Functions.
- Revise RLS em todas as tabelas expostas e as permissões do Storage antes de publicar.
- Restrinja CORS à origem HTTPS real da loja usando `CORS_ALLOWED_ORIGIN`.
- Utilize HTTPS em produção, especialmente para checkout, autenticação, câmera e geolocalização.

## Checkout e Mercado Pago

O checkout utiliza a Edge Function `create-checkout`, que deve validar os dados no servidor e criar a preferência de pagamento. A confirmação do pagamento online depende do webhook do Mercado Pago; a página de retorno do navegador não deve ser tratada como confirmação financeira.

Configure os seguintes Secrets no Supabase, conforme o ambiente:

| Secret | Finalidade |
| --- | --- |
| `MERCADOPAGO_ACCESS_TOKEN` | Token privado da aplicação Mercado Pago |
| `MERCADOPAGO_WEBHOOK_SECRET` | Validação da assinatura do webhook |
| `SITE_URL` | URL HTTPS pública da loja |
| `CORS_ALLOWED_ORIGIN` | Origem permitida para chamadas das funções |
| `RESEND_API_KEY` | Credencial do serviço de e-mail, se utilizado |
| `EMAIL_FROM` | Remetente validado para notificações por e-mail |
| `WHATSAPP_ACCESS_TOKEN` | Credencial da WhatsApp Business Platform, se utilizada |
| `WHATSAPP_PHONE_NUMBER_ID` | Identificador do número de envio |
| `WHATSAPP_TEMPLATE_NAME` | Template aprovado para notificações |

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são disponibilizados no ambiente das Edge Functions pelo Supabase. Não copie a `service_role` para o frontend nem para o Git.

### Webhook

Cadastre no painel do Mercado Pago a URL:

```text
https://SEU-PROJETO.supabase.co/functions/v1/mercadopago-webhook
```

Habilite os eventos de pagamento e configure o segredo de assinatura correspondente no Supabase. Antes de utilizar credenciais produtivas, teste pagamentos aprovados, pendentes, recusados, cancelamentos e notificações repetidas.

### Publicação das Edge Functions

A publicação deve ser feita após vincular a CLI ao projeto Supabase e conferir a configuração local:

```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase functions deploy create-checkout
supabase functions deploy mercadopago-webhook
supabase functions deploy manage-delivery
supabase functions deploy process-email-queue
supabase functions deploy process-whatsapp-queue
```

Publique também as demais funções existentes em `supabase/functions/` quando o fluxo correspondente estiver habilitado. Confira `supabase/config.toml` e as variáveis necessárias antes do deploy.

## Testes e validação

Execute os testes automatizados:

```bash
npm test
```

O projeto utiliza o Node.js Test Runner (`node --test`). Antes de uma publicação, valide também manualmente:

- Login, sessão, permissões e RLS de cada perfil.
- Cadastro, edição, desativação e consulta de produtos.
- Estoque concorrente e movimentações.
- Abertura, movimentação e fechamento de caixa.
- Checkout, cupons e confirmação via webhook.
- Cancelamento, arquivamento e restauração de pedidos.
- Atribuição de entregador, geolocalização e rastreamento público.
- Layout em larguras de celular, tablet e desktop.

## Responsividade e organização dos estilos

Os estilos estão separados por contexto:

- `assets/css/styles.css`: vitrine pública.
- `assets/css/admin.css`: login e estilos administrativos compartilhados.
- `assets/css/dashboard.css`: painel de gestão.
- `assets/css/driver.css`: área do entregador.
- `assets/css/button-theme.css`: identidade visual das ações e botões.

As regras responsivas seguem intervalos complementares para desktop, tablet e mobile. Os seletores permanecem em ordem de cascata para preservar a especificidade e o comportamento existente; as propriedades de cada bloco CSS estão organizadas alfabeticamente. Regras com responsabilidades diferentes não devem ser fundidas apenas por compartilharem um breakpoint, pois isso pode alterar a cascata.

## Implantação

O arquivo `vercel.json` contém as configurações de rotas e cabeçalhos da aplicação. Para publicar:

1. Configure o repositório e o projeto de hospedagem.
2. Defina o diretório raiz como a pasta do projeto.
3. Configure domínio e HTTPS.
4. Aplique as migrações pendentes e publique as Edge Functions no Supabase.
5. Cadastre os Secrets de produção.
6. Teste todos os fluxos críticos em ambiente real controlado antes de liberar a loja.

## Limitações e responsabilidades operacionais

- O modo local baseado em IndexedDB é útil para desenvolvimento, mas não sincroniza dados entre dispositivos e não substitui o Supabase em produção.
- O cache do PWA não permite concluir compras sem conexão.
- O rastreamento GPS depende de permissão do navegador, dispositivo compatível e HTTPS.
- O envio automatizado de e-mail e WhatsApp depende de credenciais e configurações externas válidas.
- A leitura de código de barras por câmera depende do suporte do navegador; leitores USB podem funcionar como entrada de teclado.
- O alinhamento de etiquetas impressas depende do modelo físico utilizado.
- O resgate de pontos de fidelidade e outras regras operacionais devem ser habilitados somente após validação do fluxo completo.
- A aplicação das migrações, a configuração dos Secrets, a publicação das funções e os testes nas contas remotas precisam ser executados no ambiente do proprietário.

---

**Mercado Jesi** — uma base integrada para a experiência de compra e a gestão diária da loja.


### Área do cliente

A página `cliente.html` oferece cadastro e login por e-mail, recuperação de senha, perfil, endereços, favoritos e histórico de pedidos. O acesso aos dados é protegido pelas políticas RLS e pelas funções SQL da área do cliente.

Antes de publicar a funcionalidade:

1. Aplique, em ordem, `supabase/migrations/0038_customer_account_area.sql` e `supabase/migrations/0039_customer_profile_favorites.sql`, caso ainda estejam pendentes.
2. Em Supabase → Authentication → URL Configuration, adicione a URL pública de `cliente.html` às Redirect URLs.
3. Mantenha a confirmação de e-mail habilitada. A conta só pode vincular pedidos depois que o e-mail for confirmado.
4. Teste cadastro, confirmação de e-mail, login, recuperação de senha, edição do perfil, endereços, favoritos e histórico de pedidos.
5. Confirme que cada conta visualiza somente os próprios pedidos, endereços e favoritos. O checkout da loja continua disponível sem exigir login.

A loja inclui um atalho “Minha conta” no cabeçalho e um botão de coração nos cards de produto para salvar favoritos. A opção “Comprar novamente” recupera os itens ainda disponíveis para a sacola.


## JesiBot — assistente virtual

O JesiBot usa a interface inspirada no assistente da PetLove, adaptada à identidade visual e às informações do Mercado Jesi. Está disponível na vitrine, na área do cliente e na página de rastreamento.

A API fica em `api/chatbot.js` e o navegador chama somente `/api/chatbot`. A chave do Google nunca é enviada ao frontend. O backend consulta o catálogo público `storefront_products` e as configurações de `store_settings` para fundamentar respostas sobre produtos, preços e entrega. Quando esses dados não estiverem disponíveis, o assistente deve informar a limitação em vez de inventar informações.

### Ativar o Google Gemini na Vercel

1. Acesse o projeto na Vercel → **Settings → Environment Variables**.
2. Adicione `MERCADO_JESI_GEMINI_API_KEY` com a chave criada no Google AI Studio.
3. Adicione `GEMINI_MODEL` com `gemini-2.5-flash` (opcional; esse já é o modelo padrão).
4. Salve as variáveis e faça um novo deploy.

A URL do Supabase e a chave pública `anon/publishable` já têm valores de fallback no endpoint, correspondentes à configuração pública usada pelo frontend. Se trocar de projeto Supabase, atualize também `SUPABASE_URL` e `SUPABASE_ANON_KEY` nas variáveis da Vercel.

Sem `MERCADO_JESI_GEMINI_API_KEY`, o widget continua aparecendo e informa que a IA ainda está em configuração. Não coloque a chave Gemini em `assets/js`, HTML, CSS ou qualquer arquivo público.

### Personalização

- Interface: `assets/css/chatbot.css`
- Comportamento do chat: `assets/js/chatbot.js`
- Instruções, limites e contexto de catálogo: `api/chatbot.js`
- Páginas com o widget: `index.html`, `cliente.html` e `rastreamento.html`

O JesiBot não consulta nem altera pedidos individuais. Para rastreamento, orienta o cliente a usar a página própria e o código de acompanhamento.
