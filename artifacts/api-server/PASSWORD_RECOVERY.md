# Recuperação de senha

A recuperação não está habilitada enquanto o envio transacional não estiver configurado. Nesse estado, a interface mostra a indisponibilidade e a API não gera novos links. A conclusão de links existentes é independente da disponibilidade do remetente.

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
