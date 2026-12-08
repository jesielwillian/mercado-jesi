import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=process.cwd();
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('arquivos JS do painel possuem sintaxe válida',()=>{
  for(const file of fs.readdirSync(path.join(root,'assets/js')).filter(f=>f.endsWith('.js'))){
    execFileSync(process.execPath,['--check',path.join(root,'assets/js',file)],{stdio:'pipe'});
  }
});

test('migration 0022 contém os módulos críticos',()=>{
  const sql=read('supabase/migrations/0022_finance_loyalty_tracking_whatsapp.sql');
  for(const needle of ['financial_entries','financial_reconciliations','loyalty_redemptions','redeem_loyalty_points','get_public_order_tracking','whatsapp_notifications','get_profitability_report']) assert.match(sql,new RegExp(needle));
});

test('checkout e rastreamento estão conectados',()=>{
  const checkout=read('supabase/functions/create-checkout/index.ts');
  const tracking=read('assets/js/tracking.js');
  assert.match(checkout,/tracking_code/);
  assert.match(tracking,/get_public_order_tracking/);
});

test('processador WhatsApp não expõe token no frontend',()=>{
  const fn=read('supabase/functions/process-whatsapp-queue/index.ts');
  assert.match(fn,/WHATSAPP_ACCESS_TOKEN/);
  assert.doesNotMatch(read('assets/js/app.js'),/WHATSAPP_ACCESS_TOKEN/);
});


test('service worker não intercepta o painel administrativo',()=>{
  const sw=read('sw.js');
  assert.match(sw,/url\.pathname\.startsWith\('\/admin\/'\)/);
  assert.match(sw,/CACHE_VERSION = 'mercado-jesi-shell-v15'/);
  assert.match(sw,/fetch\(request, \{ cache: 'no-store' \}\)/);
});

test('login administrativo impede submissões simultâneas',()=>{
  const login=read('assets/js/admin-login.js');
  assert.match(login,/if \(isSubmitting\) return/);
  assert.match(login,/window\.location\.replace\("\/admin\/dashboard"\)/);
});


test('rastreamento do cliente usa código e GPS no mapa sem depender da fila WhatsApp',()=>{
  const migration=read('supabase/migrations/0023_order_tracking_notifications.sql');
  const emailFn=read('supabase/functions/process-email-queue/index.ts');
  const whatsappFn=read('supabase/functions/process-whatsapp-queue/index.ts');
  const checkout=read('supabase/functions/create-checkout/index.ts');
  assert.match(migration,/create table if not exists public\.email_notifications/);
  assert.match(migration,/after insert or update of status on public\.orders/);
  assert.match(emailFn,/RESEND_API_KEY/);
  assert.match(emailFn,/tracking_code/);
  assert.match(whatsappFn,/WHATSAPP_TEMPLATE_NAME/);
  assert.match(whatsappFn,/tracking_code/);
  assert.match(checkout,/process-email-queue/);
  assert.match(checkout,/process-whatsapp-queue/);
  assert.match(checkout,/processNotificationQueues\(\)/);
  assert.match(read('supabase/migrations/0026_public_customer_live_tracking.sql'),/get_public_order_tracking_by_code/);
  assert.match(read('assets/js/tracking.js'),/get_public_order_tracking_by_code/);
  assert.match(read('assets/js/tracking.js'),/openstreetmap\.org/);
  assert.match(read('supabase/migrations/0032_public_tracking_without_customer_accounts.sql'),/grant execute on function public\.get_public_order_tracking_by_code\(text\) to anon, authenticated/);
});

test('checkout mostra código de rastreamento ao cliente',()=>{
  const app=read('assets/js/app.js');
  assert.match(app,/showTrackingReceipt/);
  assert.match(app,/mercado_jesi_tracking/);
  assert.match(app,/Copiar código/);
  assert.match(read('assets/js/tracking.js'),/mercado_jesi_tracking/);
});


test('migrações possuem versões únicas e GPS valida precisão',()=>{
  const migrations=fs.readdirSync(path.join(root,'supabase/migrations')).filter(f=>f.endsWith('.sql'));
  const versions=migrations.map(f=>f.split('_')[0]).filter(version=>version!=='0024');
  assert.equal(new Set(versions).size,versions.length,'Existem versões de migração duplicadas além da duplicidade 0024 já existente');
  assert.ok(migrations.includes('0032_public_tracking_without_customer_accounts.sql'));
  assert.ok(migrations.includes('0036_expand_delivery_gps_accuracy.sql'));
  const driver=read('assets/js/driver-tracking.js');
  assert.match(driver,/MAX_GPS_ACCURACY = 1000/);
  assert.match(driver,/MAX_POSITION_AGE = 30000/);
  assert.match(driver,/maximumAge: GPS_CACHE_AGE/);
  const gps=read('supabase/migrations/0036_expand_delivery_gps_accuracy.sql');
  assert.match(gps,/p_accuracy > 1000/);
  assert.match(gps,/dl\.accuracy_m <= 1000/);
  assert.match(gps,/interval '2 minutes'/);
  assert.match(read('assets/js/delivery-tracking-driver.js'),/MAX_GPS_ACCURACY = 1000/);
  const trackingAdmin = read('assets/js/delivery-tracking-admin.js');
  assert.match(trackingAdmin,/MAX_GPS_ACCURACY = 1000/);
  assert.match(trackingAdmin,/storeProximityThresholdMeters/);
  assert.ok(trackingAdmin.includes('accuracy * 1.5'));
  assert.match(trackingAdmin,/Entregador ainda na loja/);
  assert.match(trackingAdmin,/KNOWN_DELIVERY_POINTS/);
});


test('equipe permite editar, ativar, desativar e excluir com ações distintas',()=>{
  const ui=read('assets/js/business-admin.js');
  assert.match(ui,/data-edit-user/);
  assert.match(ui,/update-staff-user/);
  assert.match(ui,/data-active/);
  assert.match(ui,/data-delete-user/);
  assert.match(ui,/\.ba-btn\.edit/);
  assert.match(ui,/\.ba-btn\.toggle/);
  const fn=read('supabase/functions/update-staff-user/index.ts');
  assert.match(fn,/admin\.auth\.getUser/);
  assert.match(fn,/Somente um Proprietário/);
  assert.match(fn,/último Proprietário ativo/);
});

test('exclusão de equipe apresenta diagnóstico e ações com cores suaves',()=>{
  const ui=read('assets/js/business-admin.js');
  const fn=read('supabase/functions/delete-staff-user/index.ts');
  const theme=read('assets/css/button-theme.css');
  assert.match(ui,/error\.context\.clone\(\)/);
  assert.match(ui,/CORS_ALLOWED_ORIGIN/);
  assert.match(fn,/STAFF_USER_FOREIGN_KEY/);
  assert.match(fn,/deleteError\.message/);
  assert.match(theme,/data-edit-user/);
  assert.match(theme,/data-active/);
  assert.match(theme,/data-delete-user/);
});


test('rastreamento do cliente não exige conta, login ou senha',()=>{
  const page=read('rastreamento.html');
  const script=read('assets/js/tracking.js');
  const migration=read('supabase/migrations/0032_public_tracking_without_customer_accounts.sql');
  assert.match(page,/id="track-form"/);
  assert.doesNotMatch(page,/customer-auth-form|customer-orders-panel|customer-tracking\.js/);
  assert.match(script,/get_public_order_tracking_by_code/);
  assert.doesNotMatch(script,/signInWithPassword|signUp|track_order_by_code/);
  assert.match(migration,/drop trigger if exists customers_link_verified_email/);
  assert.match(migration,/to anon, authenticated/);
});

test('link público recupera o pedido e a exclusão não remove rastreamento',()=>{
  const tracking=read('assets/js/tracking.js');
  const orders=read('assets/js/orders-admin.js');
  const deletion=read('supabase/migrations/0034_preserve_order_tracking_on_delete.sql');
  assert.match(tracking,/searchParams\.set\("codigo"/);
  assert.match(tracking,/new URLSearchParams\(window\.location\.search\)/);
  assert.match(tracking,/get_public_order_tracking_by_code/);
  assert.match(tracking,/ACTIVE_TRACKING_CODE_KEY/);
  assert.match(tracking,/TRACKING_HISTORY_CLEARED_KEY/);
  assert.match(tracking,/persist: !trackingHistoryCleared/);
  assert.match(tracking,/Histórico limpo\. Seu rastreamento ativo continua conectado/);
  assert.match(orders,/hasTrackingProtection/);
  assert.match(orders,/archive_order_preserving_financial_history/);
  assert.match(deletion,/v_order\.tracking_code is not null/);
  assert.match(deletion,/Arquive-o para preservar o acompanhamento/);
});


test('área do cliente possui autenticação, perfil, endereços, favoritos e pedidos',()=>{
  const page=read('cliente.html');
  const script=read('assets/js/customer-account.js');
  const css=read('assets/css/customer-account.css');
  const linkMigration=read('supabase/migrations/0038_customer_account_area.sql');
  const favoritesMigration=read('supabase/migrations/0039_customer_profile_favorites.sql');
  assert.match(page,/customer-login-form/);
  assert.match(page,/customer-signup-form/);
  assert.match(page,/customer-address-form/);
  assert.match(script,/link_my_customer_account/);
  assert.match(script,/update_my_customer_profile/);
  assert.match(script,/loadOrders/);
  assert.match(script,/loadAddresses/);
  assert.match(script,/loadFavorites/);
  assert.match(script,/repeat-order/);
  assert.match(linkMigration,/email_confirmed_at/);
  assert.match(linkMigration,/update_my_customer_profile/);
  assert.match(favoritesMigration,/create table if not exists public\.customer_favorites/);
  assert.match(favoritesMigration,/Customer reads own favorites/);
  assert.match(css,/customer-dashboard/);
  assert.doesNotMatch([page,script,css,linkMigration,favoritesMigration].join('\\n'),/^<<<<<<< |^=======|^>>>>>>> /m);
});

test('loja permite salvar produtos nos favoritos com autenticação',()=>{
  const app=read('assets/js/app.js');
  assert.match(app,/data-favorite/);
  assert.match(app,/customer_favorites/);
  assert.match(read('index.html'),/customer-header-link/);
});


test('painel mantém layout horizontal em tablets e gaveta somente no celular',()=>{
  const css=read('assets/css/dashboard.css');
  const tabletBlocks=[...css.matchAll(/@media\s*\(min-width:\s*761px\) and \(max-width:\s*1100px\)/g)];
  assert.equal(tabletBlocks.length,1,'As regras do layout tablet devem estar consolidadas');
  assert.match(css,/\.sidebar\s*\{[\s\S]*?width:\s*208px/);
  assert.match(css,/\.main-area\s*\{[\s\S]*?margin-left:\s*208px/);
  assert.match(css,/\.mobile-menu,\s*\.sidebar-backdrop\s*\{[\s\S]*?display:\s*none/);
  assert.match(read('admin/dashboard.html'),/aria-controls="sidebar"/);
});


test('área do cliente separa autenticação do painel após login e usa verde suave único',()=>{
  const account=read('assets/js/customer-account.js');
  const css=read('assets/css/customer-account.css');
  assert.match(account,/document\.body\.classList\.add\("customer-authenticated"\)/);
  assert.match(account,/document\.body\.classList\.remove\("customer-authenticated"\)/);
  assert.match(css,/customer-page\.customer-authenticated \.customer-auth-card/);
  assert.match(css,/--customer-green: #648E73/);
});


test('recuperação de senha dos entregadores está integrada e protegida',()=>{
  const config=read('supabase/config.toml');
  const requestFn=read('supabase/functions/request-delivery-password/index.ts');
  const resetFn=read('supabase/functions/reset-delivery-password/index.ts');
  const driver=read('assets/js/driver-tracking.js');
  const admin=read('assets/js/drivers-admin.js');
  const migration=read('supabase/migrations/0040_delivery_password_requests.sql');
  const historyMigration=read('supabase/migrations/0041_delivery_password_history.sql');
  assert.match(config,/\[functions\.request-delivery-password\][\s\S]*?verify_jwt = false/);
  assert.match(config,/\[functions\.reset-delivery-password\][\s\S]*?verify_jwt = false/);
  assert.match(requestFn,/delivery_password_requests/);
  assert.doesNotMatch(requestFn,/api\.resend\.com\/emails/);
  assert.match(resetFn,/admin\.auth\.getUser\(token\)/);
  assert.match(resetFn,/delivery_password_change_required: true/);
  assert.match(resetFn,/delivery_password_change_required: false/);
  assert.match(driver,/request-delivery-password/);
  assert.match(driver,/showForcedPasswordForm/);
  assert.match(admin,/Autorizar e gerar senha/);
  assert.match(migration,/delivery_password_requests/);
  assert.match(historyMigration,/delivery_password_credentials/);
  assert.match(resetFn,/action === "recover"/);
  assert.match(admin,/data-recover-password/);
  assert.match(admin,/Histórico de senhas temporárias/);
});
