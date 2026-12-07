/* Mercado Jesi | error-translations.js | Lógica e comportamento */
const ERROR_TRANSLATIONS = [
  [
    /inventory is not defined/gi,
    "O recurso de estoque não está disponível. Atualize a página e tente novamente.",
  ],
  [
    /new row violates row-level security policy|row-level security policy|row-level security|rls policy/gi,
    "Acesso negado pelas regras de segurança do banco de dados.",
  ],
  [
    /permission denied(?: for .*)?/gi,
    "Você não tem permissão para realizar esta operação.",
  ],
  [
    /invalid login credentials|invalid credentials|invalid email or password/gi,
    "E-mail ou senha incorretos.",
  ],
  [
    /email not confirmed|email.*not.*confirmed/gi,
    "Confirme seu e-mail antes de entrar.",
  ],
  [
    /user not found|user does not exist/gi,
    "Não encontramos uma conta com esses dados.",
  ],
  [/password.*required|email.*required/gi, "Preencha seu e-mail e sua senha."],
  [
    /user already registered|already registered/gi,
    "Já existe uma conta cadastrada com este e-mail.",
  ],
  [
    /password should be at least (\d+) characters?/gi,
    "A senha precisa ter pelo menos $1 caracteres.",
  ],
  [
    /password.*too short/gi,
    "A senha é muito curta. Escolha uma senha mais longa.",
  ],
  [
    /jwt expired|token has expired|refresh token.*not found/gi,
    "Sua sessão expirou. Entre novamente.",
  ],
  [
    /auth session missing|not authenticated|authentication required/gi,
    "Sua sessão não está autenticada. Entre novamente.",
  ],
  [
    /invalid api key|apikey is invalid/gi,
    "A chave de conexão com o servidor é inválida. Verifique a configuração do Supabase.",
  ],
  [
    /failed to fetch|network request failed|networkerror|load failed|fetch failed|failed to send a request/gi,
    "Falha de conexão. Verifique sua internet e tente novamente.",
  ],
  [
    /duplicate key value violates unique constraint(?: .*)?|already exists/gi,
    "Já existe um registro com esses dados.",
  ],
  [
    /violates foreign key constraint(?: .*)?|foreign key constraint(?: .*)?/gi,
    "Não é possível concluir: este registro possui vínculos com outros dados.",
  ],
  [
    /violates check constraint(?: .*)?|check constraint(?: .*)?/gi,
    "Um dos valores informados não atende às regras do sistema.",
  ],
  [
    /null value in column .* violates not-null constraint|not-null constraint/gi,
    "Preencha todos os campos obrigatórios.",
  ],
  [
    /relation .* does not exist|table .* does not exist/gi,
    "Uma tabela necessária não foi encontrada no banco de dados. Verifique as atualizações do sistema.",
  ],
  [
    /function .* does not exist/gi,
    "Uma função necessária não foi encontrada no banco de dados. Verifique as atualizações do sistema.",
  ],
  [
    /column .* does not exist/gi,
    "Uma coluna necessária não foi encontrada no banco de dados. Verifique a estrutura da tabela.",
  ],
  [
    /invalid input syntax for type[^.]*|invalid input value for enum[^.]*/gi,
    "Um dos valores informados está em formato inválido.",
  ],
  [
    /canceling statement due to statement timeout|statement timeout|request timed out|timeout/gi,
    "A operação demorou mais que o esperado. Tente novamente.",
  ],
  [
    /unauthorized|not authorized|forbidden/gi,
    "Você não tem autorização para realizar esta operação.",
  ],
  [
    /too many requests|rate limit exceeded|email rate limit exceeded/gi,
    "Muitas tentativas em pouco tempo. Aguarde e tente novamente.",
  ],
  [
    /bucket not found/gi,
    "O armazenamento de arquivos não foi encontrado no Supabase.",
  ],
  [
    /object not found|file not found/gi,
    "O arquivo solicitado não foi encontrado.",
  ],
  [
    /payload too large|file size.*exceed/gi,
    "O arquivo enviado é maior que o limite permitido.",
  ],
  [
    /invalid email|email address.*invalid/gi,
    "O endereço de e-mail informado é inválido.",
  ],
  [/invalid password/gi, "A senha informada é inválida."],
  [
    /PGRST116\b.*|JSON object requested, multiple \(or no\) rows returned/gi,
    "O registro solicitado não foi encontrado ou a consulta retornou dados duplicados.",
  ],
  [
    /PGRST\d+\b.*|PostgREST retornou um erro técnico/gi,
    "Não foi possível consultar os dados. Atualize a página e tente novamente.",
  ],
  [
    /no rows found|0 rows|result contains 0 rows/gi,
    "Nenhum registro foi encontrado.",
  ],
  [
    /record.*not found|resource.*not found/gi,
    "O registro solicitado não foi encontrado.",
  ],
  [
    /deadlock detected/gi,
    "O sistema está processando outra operação ao mesmo tempo. Tente novamente.",
  ],
  [
    /connection refused|could not connect|server unavailable/gi,
    "Não foi possível conectar ao servidor. Tente novamente em instantes.",
  ],
  [
    /user denied geolocation|permission denied.*location|geolocation permission denied/gi,
    "O acesso à localização foi negado. Permita o uso da localização nas configurações do navegador.",
  ],
  [
    /position unavailable|location information is unavailable/gi,
    "Não foi possível obter sua localização. Verifique o GPS e tente novamente.",
  ],
  [
    /only secure origins are allowed|secure context/gi,
    "O acesso ao GPS exige uma conexão segura (HTTPS).",
  ],
  [
    /camera.*not allowed|permission denied.*camera|notallowederror/gi,
    "O acesso à câmera foi bloqueado. Permita o uso da câmera nas configurações do navegador.",
  ],
  [
    /notfounderror.*camera|no camera.*found/gi,
    "Nenhuma câmera foi encontrada neste dispositivo.",
  ],
  [
    /notreadableerror|could not start video source/gi,
    "Não foi possível iniciar a câmera. Feche outros aplicativos que possam estar usando-a e tente novamente.",
  ],
  [
    /internal server error|unexpected server error/gi,
    "O servidor apresentou uma falha inesperada. Tente novamente em instantes.",
  ],
];
export function translateErrorMessage(
  value,
  fallback = "Não foi possível concluir a operação. Tente novamente.",
) {
  let message = String(value?.message ?? value ?? "").trim();
  if (!message) return fallback;
  // Remove identificadores técnicos usados pelas funções do projeto.
  message = message.replace(
    /^(?:CREATE_ORDER|RATE_LIMIT|DELETE_ORDER|UPDATE_ORDER|HTTP_ERROR)\s*:\s*/i,
    "",
  );
  for (const [pattern, replacement] of ERROR_TRANSLATIONS) {
    message = message.replace(pattern, replacement);
  }
  // Não deixa códigos ou mensagens técnicas em inglês aparecerem para o usuário.
  if (
    /\b(error|failed|failure|denied|invalid|missing|does not exist|not found|unauthorized|forbidden|timeout|network|request|constraint|violates|authentication|exception|undefined|null value)\b/i.test(
      message,
    )
  ) {
    return fallback;
  }
  return message;
}
// Proteção adicional: traduz mensagens técnicas que algum módulo possa inserir
// diretamente no DOM, sem alterar mensagens técnicas do console.
if (typeof document !== "undefined") {
  const translateVisibleErrors = (root = document.body) => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const value = String(node.nodeValue || "").trim();
      if (!value) continue;
      const translated = translateErrorMessage(value, value);
      if (translated !== value)
        node.nodeValue = node.nodeValue.replace(value, translated);
    }
  };
  const startVisibleErrorTranslation = () => {
    translateVisibleErrors();
    const observer = new MutationObserver(() => translateVisibleErrors());
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      startVisibleErrorTranslation,
      { once: true },
    );
  } else {
    startVisibleErrorTranslation();
  }
}
