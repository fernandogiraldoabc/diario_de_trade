# Recuperação de senha

## Redefinição pelo administrador — sem e-mail

Em **Acessos e senhas** (`/admin/acessos`), o administrador encontra alunos e tutores, inclusive sem matrícula. A ação **Gerar senha** exige confirmação e apresenta uma senha temporária aleatória somente na resposta da operação e na tela atual. O administrador deve confirmar a identidade da pessoa antes de entregar a senha por um canal de confiança.

A senha temporária vence em **24 horas**. A redefinição invalida imediatamente a senha anterior, todas as sessões e os links de recuperação existentes. O próximo login permite somente criar uma senha definitiva ou sair da conta; as demais APIs são bloqueadas no servidor. A senha definitiva deve ser diferente da temporária, ter pelo menos 12 caracteres e no máximo 72 bytes em UTF-8. A conclusão revoga as sessões restritas e renova a sessão atual.

Contas exclusivamente externas e administradores não são elegíveis. Não existe recuperação administrativa de si próprio neste fluxo. Um novo reset invalida a senha temporária anterior. Se a tela com a senha for fechada antes de copiá-la, gerar outra.

O banco guarda apenas o hash bcrypt, o estado de troca obrigatória e a validade. A auditoria guarda autor, conta afetada, evento e data, nunca senhas. As consultas e respostas sensíveis usam `Cache-Control: no-store`. Solicitações de alteração exigem cabeçalho específico e origem autorizada; os limites persistentes são 10 logins por e-mail, 30 resets por administrador e 15 tentativas de troca por usuário, a cada 15 minutos.

Migração aditiva e restrita, também incluída no post-merge:

```sh
node lib/db/migrate-temporary-password.mjs
```

Não executar diff global de schema contra o banco compartilhado para instalar este recurso. Os novos campos têm valores padrão que preservam as contas e sessões existentes.

Testes com contas descartáveis:

```sh
pnpm --filter @workspace/cursos exec tsx --test ../../artifacts/api-server/src/lib/temporary-password.test.ts
```

## Recuperação por e-mail — opcional

A interface deste fluxo está oculta por `EMAIL_PASSWORD_RECOVERY_VISIBLE = false` em `artifacts/cursos/src/lib/password-reset-api.ts`. O menu, o link de login e as duas páginas por e-mail usam a mesma chave; acesso direto às páginas redireciona ao início enquanto estiver desativada. As implementações de frontend e backend permanecem preservadas. Após configurar e verificar a entrega real, alterar a chave para `true` e publicar a atualização. A redefinição administrativa e a troca obrigatória não dependem dessa chave.

A recuperação por e-mail não está habilitada enquanto o envio transacional não estiver configurado. Nesse estado, a interface mostra a indisponibilidade e a API não gera novos links. A conclusão de links existentes é independente da disponibilidade do remetente. Isso não impede o uso da redefinição administrativa acima.

## Configuração para ativar

1. Autorizar a integração Resend para código da aplicação. Não colocar chaves no chat, no código ou neste documento.
2. Configurar um domínio/remetente verificado no provedor.
3. Configurar `RESEND_API_KEY` como segredo e `PASSWORD_RESET_FROM` como endereço do remetente verificado.
4. Configurar `PASSWORD_RESET_APP_URL` como URL HTTPS confiável da aplicação, incluindo o caminho base quando houver. Obter a URL publicada pelo mecanismo de publicação; nunca inferi-la do nome do projeto ou do cabeçalho da requisição.
5. Reiniciar a API e confirmar a entrega com uma conta de teste antes de anunciar a recuperação como disponível. Na publicação, aplicar as novas tabelas de recuperação ao banco utilizado pela API.

O serviço usa a API HTTPS do Resend; sem credenciais não existe fallback, envio simulado ou exposição de links na resposta HTTP. Para desenvolvimento, configurar URL e remetente próprios em ambiente de desenvolvimento quando for testar entrega real.

## Segurança e verificação

Tokens de 256 bits são enviados no fragmento da URL, mantidos apenas na memória do formulário e armazenados somente como hash no banco. Expiram em 30 minutos. A transação de conclusão bloqueia a conta, consome o token, altera o hash bcrypt, revoga tokens e sessões da conta e estabelece uma nova sessão. Contas exclusivamente federadas não recebem senha local.

Os limites de solicitação são persistentes no banco: 30 operações por endereço de conexão em 15 minutos e 3 solicitações por identidade/conta em 15 minutos. Não se confia em cabeçalhos de IP arbitrários; atrás de um proxy, o limite por conexão pode ser compartilhado. Antes de ampliar o tráfego, configurar confiança no proxy somente com uma topologia validada.

Testes de segurança com contas descartáveis:

```sh
pnpm --filter @workspace/cursos exec tsx --test ../../artifacts/api-server/src/lib/password-reset.test.ts
```

O transporte é substituído apenas por uma função injetada no teste para verificar regras e falhas. Isso não valida entrega real. Os testes não alteram contas existentes nem imprimem tokens, senhas ou links.
