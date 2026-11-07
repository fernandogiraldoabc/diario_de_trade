# Comparativo semanal

Nova tela `/comparativo-semanal`, sem substituir Meu Caminho ou Analista x Operador.

## Regras

- Semana de segunda a sexta; datas de calendário não dependem do fuso do servidor.
- Potencial e quantidades do tutor são referências globais, editáveis por administradores e tutores mesmo sem selecionar aluno.
- Aluno altera somente seus próprios dados: risco semanal, quatro quantidades, notas, gráfico e resultado confirmado. Contagens ausentes são `null`, diferentes de zero.
- Administrador pode consultar alunos; tutor consulta alunos matriculados, seguindo o acesso aos diários já existente. Nenhum dos dois altera os dados pessoais do aluno.
- GET não cria registros; risco é por aluno e semana, nunca global.

## Relatório

O print salvo em `journal_days.performance_image_url` é reaproveitado sem novo upload. Tesseract executa localmente no servidor com dados de idioma empacotados; não precisa de chave de IA, serviço externo de reconhecimento ou download de modelo em tempo de execução.

O reconhecimento usa as coordenadas das palavras para reconstruir cada linha da esquerda para a direita. A ordem dos blocos de texto do OCR não é confiável para relatórios com várias colunas. O valor do total deve estar na mesma linha visual do rótulo; não se busca um valor financeiro em outra linha.

A leitura procura **Resultado Total**, não Resultado Líquido. Todos os dias reconhecidos devem coincidir com o dia selecionado. Sem data reconhecível, a prévia exige uma confirmação adicional de que o relatório é exclusivamente do dia selecionado. Relatórios com outra data ou multidia e valores ambíguos continuam bloqueados, nunca zero automático. Meu Caminho avisa antes do upload para incluir a data e o total no print.

A leitura gera prévia com validade de 30 minutos; não altera o resultado. Confirmação explícita grava o valor e a origem. A prévia pertence ao aluno e ao dia, é consumida uma única vez e fica inválida se o caminho do relatório mudar. O aluno pode corrigir o valor antes de confirmar. Entrada manual é identificada como manual. Substituição posterior do print sinaliza revisão necessária sem sobrescrever o valor.

OCR é limitado a uma execução simultânea por processo, 45 segundos por execução e dez solicitações por aluno a cada 15 minutos. O formato testado é o cabeçalho do relatório fornecido pelo usuário; prints ilegíveis ou layouts incompatíveis exigem preenchimento manual.

## Gráficos privados

Upload direto para App Storage, reserva vinculada ao aluno, JPEG/PNG/WebP de até 10 MB e 40 megapixels. Finalização valida bytes e tipo, recodifica como WebP e cria uma cópia imutável fora do caminho de staging. Troca do caminho ocorre em transação somente após sucesso, preservando o gráfico anterior em falhas.

Arquivos só são expostos pelas rotas autenticadas do comparativo. A rota genérica de armazenamento bloqueia tanto staging quanto arquivos finalizados do comparativo. Staging expirado é limpo oportunisticamente em novos uploads; gráfico anterior é removido após substituição.

## Operação

Migração aditiva e restrita:

```sh
node lib/db/migrate-weekly-comparison.mjs
```

Também incluída no post-merge. Não executar diff/push global contra o banco compartilhado.

Verificação:

```sh
pnpm --filter @workspace/api-server run test:comparison
```

O teste usa schema temporário isolado, usuários e arquivos sintéticos; remove tudo ao terminar. Cobre autorização, datas, nulos/zero, referências compartilhadas, persistência individual, OCR real do exemplo, confirmação, substituição da origem e privacidade/finalização de gráficos.

Fixtures de navegador opcionais usam `comparison.browser-fixture.ts`, manifesto privado em `/tmp` e contas com prefixo exclusivo. Qualquer edição de referência nesses testes deve se limitar à data futura reservada no manifesto. Executar `cleanup` ao concluir, nunca usar contas reais para testes.
