/* Mercado Jesi | button-theme.js | Lógica e comportamento */
(() => {
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const classify = el => {
        if (!el || el.dataset.mjThemeApplied === '1')
            return;
        const tag = el.tagName?.toLowerCase();
        if (!['button', 'a'].includes(tag))
            return;
        const text = norm(el.innerText || el.textContent);
        const data = norm(Object.values(el.dataset || {}).join(' '));
        const meta = norm([el.id, el.className, data, el.getAttribute('aria-label')].join(' '));
        let c = 'mj-action-generic';
        if (/excluir|remover|deletar|apagar|delete/.test(text + ' ' + meta))
            c = 'mj-action-delete';
        else if (/desativar|inativar|bloquear/.test(text + ' ' + meta))
            c = 'mj-action-disable';
        else if (/ativar|habilitar|restaurar|reativar/.test(text + ' ' + meta))
            c = 'mj-action-enable';
        else if (/historico|history/.test(text + ' ' + meta))
            c = 'mj-action-history';
        else if (/movimentar|movimento|move/.test(text + ' ' + meta))
            c = 'mj-action-move';
        else if (/atualizar|update/.test(text + ' ' + meta))
            c = 'mj-action-update';
        else if (/recarregar|refresh|tentar novamente/.test(text + ' ' + meta))
            c = 'mj-action-refresh';
        else if (/editar|edit/.test(text + ' ' + meta))
            c = 'mj-action-edit';
        else if (/cancelar|fechar|voltar/.test(text + ' ' + meta))
            c = 'mj-action-cancel';
        else if (/limpar|clear/.test(text + ' ' + meta))
            c = 'mj-action-clear';
        else if (/salvar|guardar|confirmar|concluir|cadastrar|criar|adicionar|finalizar|pagar/.test(text + ' ' + meta))
            c = 'mj-action-save';
        else if (/mapa|localizacao|localização/.test(text + ' ' + meta))
            c = 'mj-action-map';
        else if (/visualizar|detalhes|ver |abrir|view/.test(text + ' ' + meta))
            c = 'mj-action-view';
        else if (/filtrar|aplicar filtro|filter/.test(text + ' ' + meta))
            c = 'mj-action-filter';
        else if (/proxima|próxima|next/.test(text + ' ' + meta))
            c = 'mj-action-next';
        else if (/anterior|back/.test(text + ' ' + meta))
            c = 'mj-action-back';
        else if (/novo |nova |new /.test(text + ' ' + meta))
            c = 'mj-action-new';
        else if (/entrar|login/.test(text + ' ' + meta))
            c = 'mj-action-login';
        else if (/conciliar|marcar pago|reabrir/.test(text + ' ' + meta))
            c = 'mj-action-toggle';
        el.classList.add('mj-btn-theme', c);
        if (/desativar|ativar/.test(text) && /category|categor|toggle/.test(meta))
            el.classList.add(/desativar/.test(text) ? 'mj-action-disable' : 'mj-action-enable');
        el.dataset.mjThemeApplied = '1';
    };
    const scan = () => document.querySelectorAll('button,a').forEach(classify);
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', scan);
    else
        scan();
    new MutationObserver(() => scan()).observe(document.documentElement, { subtree: true, childList: true });
})();
