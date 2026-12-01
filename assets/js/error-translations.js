/* Mercado Jesi | error-translations.js | Lógica e comportamento */
const ERROR_TRANSLATIONS = [
    [/inventory is not defined/ig, "O recurso de estoque não está disponível. Atualize a página e tente novamente."],
    [/new row violates row-level security policy|row-level security policy|row-level security|rls policy/ig, "Acesso negado pelas regras de segurança do banco de dados."],
    [/permission denied(?: for .*)?/ig, "Você não tem permissão para realizar esta operação."],
    [/invalid login credentials|invalid credentials/ig, "E-mail ou senha incorretos."],
    [/email not confirmed/ig, "Confirme seu e-mail antes de entrar."],
    [/user already registered|already registered/ig, "Já existe uma conta cadastrada com este e-mail."],
    [/password should be at least (\d+) characters?/ig, "A senha precisa ter pelo menos $1 caracteres."],
    [/password.*too short/ig, "A senha é muito curta. Escolha uma senha mais longa."],
    [/jwt expired|token has expired|refresh token.*not found/ig, "Sua sessão expirou. Entre novamente."],
    [/auth session missing|not authenticated|authentication required/ig, "Sua sessão não está autenticada. Entre novamente."],
    [/invalid api key|apikey is invalid/ig, "A chave de conexão com o servidor é inválida. Verifique a configuração do Supabase."],
    [/failed to fetch|network request failed|networkerror|load failed|fetch failed|failed to send a request/ig, "Falha de conexão. Verifique sua internet e tente novamente."],
    [/duplicate key value violates unique constraint(?: .*)?|already exists/ig, "Já existe um registro com esses dados."],
    [/violates foreign key constraint(?: .*)?|foreign key constraint(?: .*)?/ig, "Não é possível concluir: este registro possui vínculos com outros dados."],
    [/violates check constraint(?: .*)?|check constraint(?: .*)?/ig, "Um dos valores informados não atende às regras do sistema."],
    [/null value in column .* violates not-null constraint|not-null constraint/ig, "Preencha todos os campos obrigatórios."],
    [/relation .* does not exist|table .* does not exist/ig, "Uma tabela necessária não foi encontrada no banco de dados. Verifique as atualizações do sistema."],
    [/function .* does not exist/ig, "Uma função necessária não foi encontrada no banco de dados. Verifique as atualizações do sistema."],
    [/column .* does not exist/ig, "Uma coluna necessária não foi encontrada no banco de dados. Verifique a estrutura da tabela."],
    [/invalid input syntax for type[^.]*|invalid input value for enum[^.]*/ig, "Um dos valores informados está em formato inválido."],
    [/canceling statement due to statement timeout|statement timeout|request timed out|timeout/ig, "A operação demorou mais que o esperado. Tente novamente."],
    [/unauthorized|not authorized|forbidden/ig, "Você não tem autorização para realizar esta operação."],
    [/too many requests|rate limit exceeded|email rate limit exceeded/ig, "Muitas tentativas em pouco tempo. Aguarde e tente novamente."],
    [/bucket not found/ig, "O armazenamento de arquivos não foi encontrado no Supabase."],
    [/object not found|file not found/ig, "O arquivo solicitado não foi encontrado."],
    [/payload too large|file size.*exceed/ig, "O arquivo enviado é maior que o limite permitido."],
    [/invalid email|email address.*invalid/ig, "O endereço de e-mail informado é inválido."],
    [/invalid password/ig, "A senha informada é inválida."],
    [/PGRST116\b.*|JSON object requested, multiple \(or no\) rows returned/ig, "O registro solicitado não foi encontrado ou a consulta retornou dados duplicados."],
    [/PGRST\d+\b.*|PostgREST retornou um erro técnico/ig, "Não foi possível consultar os dados. Atualize a página e tente novamente."],
    [/no rows found|0 rows|result contains 0 rows/ig, "Nenhum registro foi encontrado."],
    [/record.*not found|resource.*not found/ig, "O registro solicitado não foi encontrado."],
    [/deadlock detected/ig, "O sistema está processando outra operação ao mesmo tempo. Tente novamente."],
    [/connection refused|could not connect|server unavailable/ig, "Não foi possível conectar ao servidor. Tente novamente em instantes."],
    [/user denied geolocation|permission denied.*location|geolocation permission denied/ig, "O acesso à localização foi negado. Permita o uso da localização nas configurações do navegador."],
    [/position unavailable|location information is unavailable/ig, "Não foi possível obter sua localização. Verifique o GPS e tente novamente."],
    [/only secure origins are allowed|secure context/ig, "O acesso ao GPS exige uma conexão segura (HTTPS)."],
    [/camera.*not allowed|permission denied.*camera|notallowederror/ig, "O acesso à câmera foi bloqueado. Permita o uso da câmera nas configurações do navegador."],
    [/notfounderror.*camera|no camera.*found/ig, "Nenhuma câmera foi encontrada neste dispositivo."],
    [/notreadableerror|could not start video source/ig, "Não foi possível iniciar a câmera. Feche outros aplicativos que possam estar usando-a e tente novamente."],
    [/internal server error|unexpected server error/ig, "O servidor apresentou uma falha inesperada. Tente novamente em instantes."]
];
export function translateErrorMessage(value, fallback = "Não foi possível concluir a operação. Tente novamente.") {
    let message = String(value?.message ?? value ?? "").trim();
    if (!message)
        return fallback;
    // Remove identificadores técnicos usados pelas funções do projeto.
    message = message.replace(/^(?:CREATE_ORDER|RATE_LIMIT|DELETE_ORDER|UPDATE_ORDER|HTTP_ERROR)\s*:\s*/i, "");
    for (const [pattern, replacement] of ERROR_TRANSLATIONS) {
        message = message.replace(pattern, replacement);
    }
    // Não deixa códigos ou mensagens técnicas em inglês aparecerem para o usuário.
    if (/\b(error|failed|failure|denied|invalid|missing|does not exist|not found|unauthorized|forbidden|timeout|network|request|constraint|violates|authentication|exception|undefined|null value)\b/i.test(message)) {
        return fallback;
    }
    return message;
}
