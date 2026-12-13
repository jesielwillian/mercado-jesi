<p align="center">
  <img src="assets/imagens/jesi-logo.webp" alt="Mercado Jesi" width="190" />
</p>

<h1 align="center">Mercado Jesi</h1>

<p align="center">
  <strong>Uma experiência de mercado conectada: da escolha dos produtos à entrega na porta.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/PLATAFORMA-E--COMMERCE-fedf37?style=for-the-badge&labelColor=171717" alt="Plataforma e-commerce" />
  <img src="https://img.shields.io/badge/INTERFACE-RESPONSIVA-fedf37?style=for-the-badge&labelColor=171717" alt="Interface responsiva" />
  <img src="https://img.shields.io/badge/BACKEND-SUPABASE-fedf37?style=for-the-badge&labelColor=171717" alt="Backend Supabase" />
</p>

<p align="center">
  <a href="#visao-geral">Visão geral</a> ·
  <a href="#experiencia-de-compra">Experiência de compra</a> ·
  <a href="#gestao-da-operacao">Gestão</a> ·
  <a href="#tecnologias">Tecnologias</a> ·
  <a href="#configuracao">Configuração</a>
</p>

---

<a id="visao-geral"></a>

## <img src="https://api.iconify.design/lucide:store.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Visão geral

O **Mercado Jesi** é uma plataforma web desenvolvida para integrar a presença digital do mercado às rotinas que mantêm a loja funcionando. A solução reúne uma vitrine de produtos, jornada de compra, checkout, área do cliente, painel administrativo, ponto de venda, gestão de estoque e logística de entregas.

Mais do que um catálogo on-line, o projeto conecta diferentes etapas da operação em uma única aplicação: o cliente encontra produtos e acompanha seus pedidos, enquanto a equipe administra cadastros, vendas, caixa, estoque e entregas em áreas específicas.

<p align="center">
  <img src="assets/imagens/imagem-hero.webp" alt="Apresentação visual do Mercado Jesi" width="100%" />
</p>

## <img src="https://api.iconify.design/lucide:sparkles.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Destaques da plataforma

<table>
  <tr>
    <td width="50%" valign="top">
      <h3><img src="https://api.iconify.design/lucide:shopping-basket.svg?color=%23fedf37" width="20" align="absmiddle" /> Compra simplificada</h3>
      Catálogo por categorias, busca de produtos, sacola persistente e checkout integrado.
    </td>
    <td width="50%" valign="top">
      <h3><img src="https://api.iconify.design/lucide:layout-dashboard.svg?color=%23fedf37" width="20" align="absmiddle" /> Gestão centralizada</h3>
      Painel administrativo com módulos para acompanhar vendas, pedidos, estoque e operação.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3><img src="https://api.iconify.design/lucide:truck.svg?color=%23fedf37" width="20" align="absmiddle" /> Entrega acompanhada</h3>
      Área do entregador, atualização de status, localização GPS e rastreamento público.
    </td>
    <td width="50%" valign="top">
      <h3><img src="https://api.iconify.design/lucide:bot.svg?color=%23fedf37" width="20" align="absmiddle" /> Atendimento com IA</h3>
      JesiBot integrado ao Gemini para responder com contexto do catálogo e das configurações da loja.
    </td>
  </tr>
</table>

<a id="experiencia-de-compra"></a>

## <img src="https://api.iconify.design/lucide:shopping-cart.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Experiência de compra

A vitrine pública foi pensada para facilitar a descoberta de produtos e conduzir o consumidor até a finalização do pedido.

- **Catálogo e descoberta:** produtos organizados por categorias, pesquisa e apresentação de informações comerciais.
- **Sacola de compras:** itens mantidos no navegador entre visitas.
- **Checkout:** criação do pedido por função server-side, com validação de preço e disponibilidade no servidor.
- **Pagamento on-line:** integração com Mercado Pago Checkout Pro e confirmação de pagamento por webhook.
- **Consulta de pedidos:** busca de pedido e acompanhamento por código de rastreamento.
- **Contato com a loja:** mensagens enviadas pela interface pública e disponibilizadas para a equipe.
- **PWA:** manifesto e Service Worker para permitir a instalação da experiência em dispositivos compatíveis.

### Área do cliente

A página `cliente.html` reúne recursos de conta e relacionamento:

- Cadastro, login por e-mail e recuperação de senha.
- Edição de perfil e gerenciamento de endereços.
- Lista de produtos favoritos.
- Histórico de pedidos e opção de comprar novamente, considerando a disponibilidade atual dos itens.

O checkout permanece disponível sem exigir que o consumidor entre em uma conta. O acesso aos dados pessoais é controlado pelas políticas de segurança do Supabase.

<a id="gestao-da-operacao"></a>

## <img src="https://api.iconify.design/lucide:monitor-cog.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Gestão da operação

O painel administrativo concentra ferramentas para a equipe acompanhar e executar atividades do mercado.

| Módulo | Recursos disponíveis |
| --- | --- |
| **Visão geral** | Indicadores e acompanhamento das informações operacionais. |
| **Produtos e categorias** | Cadastro, edição, organização, imagens e disponibilidade. |
| **Estoque** | Controle de quantidades e movimentações. |
| **Pedidos** | Consulta, atualização de etapas, arquivamento, restauração e exclusão segura conforme regras implementadas. |
| **Clientes** | Consulta e administração dos registros de clientes. |
| **Fornecedores** | Cadastro e manutenção de fornecedores. |
| **PDV e caixa** | Ponto de venda, abertura, movimentações e fechamento de caixa. |
| **Operações** | Compras, recebimento, lotes, validade, separação, códigos de barras, etiquetas e fidelidade. |
| **Entregas** | Gestão de entregadores, atribuição e acompanhamento de entregas. |
| **Mensagens e configurações** | Recebimento de contatos e manutenção de configurações da loja. |

O acesso administrativo utiliza Supabase Auth, perfis de equipe e políticas de Row Level Security (RLS). As permissões efetivas devem ser revisadas no ambiente Supabase antes da publicação.

## <img src="https://api.iconify.design/lucide:truck.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Entregas e rastreamento

A logística possui uma área dedicada ao entregador (`entregador.html`) e uma página pública de acompanhamento (`rastreamento.html`).

- A equipe pode administrar entregadores e atribuir entregas.
- O entregador utiliza uma interface própria para consultar e atualizar o andamento do serviço.
- O compartilhamento de localização utiliza GPS do dispositivo, sujeito à permissão do navegador e ao uso de HTTPS.
- O cliente acompanha o pedido por meio de um código de rastreamento.
- Atualizações de status e localização são apoiadas pelas estruturas de banco e funções implementadas no Supabase.

## <img src="https://api.iconify.design/lucide:bot.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> JesiBot — assistente virtual

O **JesiBot** é o assistente conversacional do Mercado Jesi. O componente está disponível na vitrine, na área do cliente e na página de rastreamento.

A interface do chat é executada no navegador, enquanto a comunicação com o modelo passa pelo endpoint `api/chatbot.js`. A integração utiliza Google Gemini. Quando configurado, o backend consulta o catálogo público e as configurações da loja para contextualizar respostas sobre produtos, preços e entrega.

O assistente deve informar quando não encontrar dados suficientes, sem inventar preços, produtos ou condições de entrega.

**Arquivos principais**

- `api/chatbot.js` — endpoint, integração com Gemini e contexto utilizado nas respostas.
- `assets/js/chatbot.js` — comportamento do chat no navegador.
- `assets/css/chatbot.css` — apresentação visual do componente.

Para ativar a integração, configure `MERCADO_JESI_GEMINI_API_KEY` nas variáveis de ambiente da Vercel. `GEMINI_MODEL` é opcional e utiliza `gemini-2.5-flash` como modelo padrão.

<a id="tecnologias"></a>

## <img src="https://api.iconify.design/lucide:layers-3.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Tecnologias

| Camada | Tecnologias e serviços |
| --- | --- |
| Frontend | HTML5, CSS3 e JavaScript com ES Modules |
| Interface | CSS responsivo, Flexbox, Grid e variáveis CSS |
| Backend e banco | Supabase, PostgreSQL, Auth, RLS, Storage e Realtime |
| Lógica server-side | Supabase Edge Functions e funções RPC em SQL |
| Pagamentos | Mercado Pago Checkout Pro e webhook |
| Assistente virtual | Google Gemini |
| Mapas e localização | OpenStreetMap e geolocalização do navegador |
| Aplicação instalável | Web App Manifest e Service Worker (PWA) |
| Hospedagem | Configuração de implantação com Vercel |
| Testes | Node.js Test Runner |

## <img src="https://api.iconify.design/lucide:folder-tree.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Estrutura do projeto

```text
mercado-jesi/
├── admin/
│   ├── dashboard.html          # Painel administrativo
│   └── index.html              # Acesso da equipe
├── api/
│   └── chatbot.js              # Endpoint do JesiBot
├── assets/
│   ├── css/                    # Estilos da aplicação
│   ├── imagens/                # Logo, ícones e imagens
│   └── js/                     # Módulos JavaScript
├── entregador/
│   └── index.html              # Entrada da área do entregador
├── supabase/
│   ├── functions/              # Edge Functions
│   ├── migrations/             # Migrações SQL
│   └── config.toml             # Configuração do Supabase
├── tests/                     # Testes automatizados
├── cliente.html                # Área do cliente
├── entregador.html             # Área do entregador
├── index.html                  # Vitrine pública
├── rastreamento.html           # Acompanhamento de pedidos
├── manifest.webmanifest        # Metadados do PWA
├── sw.js                       # Service Worker
├── vercel.json                 # Rotas e cabeçalhos
└── readme.md                   # Documentação
```

## <img src="https://api.iconify.design/lucide:terminal.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Executar localmente

O projeto utiliza módulos JavaScript e recursos que precisam ser servidos por HTTP. **Não abra `index.html` diretamente com `file://`.**

### Pré-requisitos

- Node.js instalado para executar os testes e utilizar o servidor local.
- Acesso a um projeto Supabase para testar os recursos que dependem de backend.

### Iniciar a aplicação

Na pasta raiz do projeto, execute:

```bash
npx serve .
```

Acesse o endereço HTTP informado no terminal (normalmente `http://localhost:3000`). Como alternativa, abra a pasta no Visual Studio Code e utilize a extensão Live Server a partir de `index.html`.

### Executar os testes

```bash
npm test
```

Os testes utilizam o executor nativo `node --test` e os arquivos em `tests/`.

<a id="configuracao"></a>

## <img src="https://api.iconify.design/lucide:database.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Configuração do Supabase

O frontend utiliza a URL do projeto e uma chave pública (`anon`/`publishable`) em `assets/js/config.js`. Essas informações públicas não substituem as regras de segurança do banco.

1. Crie ou selecione o projeto Supabase.
2. Confira a URL e a chave pública utilizadas pelo frontend.
3. Faça backup do banco remoto antes de qualquer alteração de schema.
4. Confira o histórico de migrações já aplicadas.
5. Aplique somente as migrações pendentes, respeitando a sequência em `supabase/migrations/`.
6. Configure autenticação, perfis da equipe, políticas RLS e políticas do Storage.
7. Teste os fluxos com contas e permissões diferentes antes de publicar.

> **Atenção:** não reaplique migrações que já foram executadas no banco remoto. A pasta `supabase/migrations/` contém alterações incrementais do projeto; valide o estado real do banco antes de executar comandos.

### Variáveis e segredos

O arquivo `.env.example` serve como referência. Configure os valores privados nos Secrets do Supabase ou nas variáveis de ambiente do serviço correspondente, nunca em arquivos públicos.

| Variável / Secret | Uso |
| --- | --- |
| `MERCADOPAGO_ACCESS_TOKEN` | Credencial privada do Mercado Pago. |
| `MERCADOPAGO_WEBHOOK_SECRET` | Validação da assinatura do webhook. |
| `SITE_URL` | URL pública HTTPS da loja. |
| `CORS_ALLOWED_ORIGIN` | Origem permitida para chamadas das funções. |
| `RESEND_API_KEY` | Credencial de envio de e-mail, se utilizada. |
| `EMAIL_FROM` | Remetente validado para notificações. |
| `WHATSAPP_ACCESS_TOKEN` | Credencial da WhatsApp Business Platform, se utilizada. |
| `WHATSAPP_PHONE_NUMBER_ID` | Identificador do número de envio. |
| `WHATSAPP_TEMPLATE_NAME` | Template aprovado para notificações. |
| `MERCADO_JESI_GEMINI_API_KEY` | Chave da API Gemini usada pelo JesiBot na Vercel. |
| `GEMINI_MODEL` | Modelo Gemini; opcional, padrão `gemini-2.5-flash`. |

As Edge Functions recebem `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente do Supabase. **Nunca exponha `service_role`, tokens privados ou chaves secretas em HTML, CSS, JavaScript público ou no repositório.**

### Checkout e webhook do Mercado Pago

A função `create-checkout` prepara o fluxo de pagamento no servidor. A confirmação financeira deve ser processada pelo webhook do Mercado Pago — o retorno do navegador, isoladamente, não comprova que um pagamento foi aprovado.

Cadastre no painel do Mercado Pago a URL do webhook no formato:

```text
https://SEU-PROJETO.supabase.co/functions/v1/mercadopago-webhook
```

Configure os eventos de pagamento e o segredo de assinatura correspondente. Teste pagamentos aprovados, pendentes, recusados, cancelamentos e notificações repetidas antes de habilitar credenciais de produção.

### Publicação das Edge Functions

Após instalar e autenticar a CLI do Supabase, vincule o projeto e publique as funções necessárias ao ambiente:

```bash
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase functions deploy create-checkout
supabase functions deploy mercadopago-webhook
supabase functions deploy manage-delivery
supabase functions deploy process-email-queue
supabase functions deploy process-whatsapp-queue
```

Publique também as demais funções existentes em `supabase/functions/` quando os respectivos fluxos estiverem habilitados. Confira a configuração e os Secrets exigidos por cada função.

## <img src="https://api.iconify.design/lucide:shield-check.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Segurança e cuidados de produção

- Nunca envie `service_role`, tokens privados ou segredos para o navegador.
- Mantenha credenciais privadas somente em variáveis seguras/Secrets do ambiente server-side.
- Valide preço, desconto, estoque, total do pedido e permissões no servidor; não confie nos valores recebidos do cliente.
- Utilize RLS nas tabelas acessíveis pela aplicação e revise as políticas do Storage.
- Mantenha operações financeiras e alterações críticas em RPCs transacionais ou Edge Functions com validação apropriada.
- Restrinja `CORS_ALLOWED_ORIGIN` ao domínio HTTPS real da loja.
- Utilize HTTPS em produção, especialmente para autenticação, checkout, câmera e geolocalização.
- Faça backup e revise as migrações antes de atualizar o banco remoto.

## <img src="https://api.iconify.design/lucide:rocket.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Implantação

O repositório inclui `vercel.json` com configurações de rotas e cabeçalhos. Para publicar uma versão:

1. Importe o repositório na Vercel e selecione a pasta raiz do projeto.
2. Configure o domínio e o HTTPS.
3. Cadastre as variáveis de ambiente exigidas pelo frontend e pelo JesiBot.
4. Configure o projeto Supabase, aplique somente as migrações pendentes e publique as Edge Functions necessárias.
5. Configure os Secrets de pagamento, notificações e demais integrações habilitadas.
6. Execute os testes e valide os fluxos críticos em ambiente controlado antes de liberar a versão.

## <img src="https://api.iconify.design/lucide:clipboard-check.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Checklist de validação

Antes de uma publicação, confira:

- [ ] Login, sessão, perfis e políticas RLS.
- [ ] Cadastro, edição, consulta e disponibilidade de produtos.
- [ ] Estoque e movimentações, inclusive operações concorrentes.
- [ ] Abertura, movimentações e fechamento de caixa.
- [ ] Checkout, cupons e confirmação por webhook.
- [ ] Cancelamento, arquivamento e restauração de pedidos.
- [ ] Cadastro e acesso à área do cliente, endereços e favoritos.
- [ ] Atribuição de entregadores, GPS e rastreamento público.
- [ ] JesiBot com chave válida e respostas baseadas nos dados disponíveis.
- [ ] Layout em celulares, tablets e desktops.
- [ ] Instalação PWA e comportamento esperado quando estiver sem conexão.

## <img src="https://api.iconify.design/lucide:info.svg?color=%23fedf37" width="23" height="23" align="absmiddle" /> Observações e limites conhecidos

- O modo local baseado em IndexedDB é útil para desenvolvimento, mas não sincroniza dados entre dispositivos nem substitui o Supabase em produção.
- O cache do PWA não garante a conclusão de compras sem conexão.
- O rastreamento GPS depende de permissão do navegador, dispositivo compatível e HTTPS.
- E-mail e WhatsApp automatizados dependem de credenciais, templates e configurações externas válidas.
- A leitura de código de barras por câmera depende do suporte do navegador; leitores USB podem funcionar como entrada de teclado.
- A impressão e o alinhamento das etiquetas dependem do equipamento e do modelo físico utilizado.
- Recursos operacionais, como fidelidade e notificações, dependem da configuração e da validação de seus fluxos no ambiente real.

---

<p align="center">
  <strong>Mercado Jesi</strong><br />
  Compra prática para o cliente. Gestão conectada para a loja.
</p>

<p align="center">
  <sub>Documentação do projeto · Atualize este arquivo sempre que os recursos, integrações ou procedimentos de implantação mudarem.</sub>
</p>
